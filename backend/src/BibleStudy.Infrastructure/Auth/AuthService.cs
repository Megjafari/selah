using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using BibleStudy.Application.Auth;
using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Domain.Entities;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace BibleStudy.Infrastructure.Auth;

public partial class AuthService : IAuthService, IAccountService
{
    public const int MinPasswordLength = 8;

    private readonly IUserRepository _userRepository;
    private readonly IRefreshTokenRepository _refreshTokenRepository;
    private readonly IPasswordHasher _passwordHasher;
    private readonly JwtSettings _jwtSettings;
    private readonly ICurrentUser _currentUser;
    private readonly IGoogleTokenValidator _google;
    private readonly IApiKeyRepository _apiKeys;

    public AuthService(
        IUserRepository userRepository,
        IRefreshTokenRepository refreshTokenRepository,
        IPasswordHasher passwordHasher,
        IOptions<JwtSettings> jwtSettings,
        ICurrentUser currentUser,
        IGoogleTokenValidator google,
        IApiKeyRepository apiKeys)
    {
        _apiKeys = apiKeys;
        _google = google;
        _userRepository = userRepository;
        _refreshTokenRepository = refreshTokenRepository;
        _passwordHasher = passwordHasher;
        _jwtSettings = jwtSettings.Value;
        _currentUser = currentUser;
    }

    public async Task<AuthResponseDto> RegisterAsync(RegisterDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Email))
            throw new ArgumentException("Email is required.");
        if (string.IsNullOrWhiteSpace(dto.Username))
            throw new ArgumentException("Username is required.");
        if (string.IsNullOrWhiteSpace(dto.Password) || dto.Password.Length < 8)
            throw new ArgumentException("Password must be at least 8 characters.");

        if (await _userRepository.ExistsByEmailAsync(dto.Email))
            throw new ArgumentException("Email is already registered.");
        if (await _userRepository.ExistsByUsernameAsync(dto.Username))
            throw new ArgumentException("Username is already taken.");

        var user = new User
        {
            Email = dto.Email,
            Username = dto.Username,
            PasswordHash = _passwordHasher.Hash(dto.Password),
            CreatedAt = DateTime.UtcNow
        };

        await _userRepository.AddAsync(user);

        return await IssueTokensAsync(user);
    }

    public async Task<AuthResponseDto> LoginAsync(LoginDto dto)
    {
        // Either the username or the account's email address.
        var login = dto.Username?.Trim() ?? "";
        var user = await _userRepository.GetByUsernameAsync(login);
        if (user is null && login.Contains('@'))
            user = await _userRepository.GetByEmailAsync(login);
        // Accounts made with Google have no password to check against.
        if (user is null || string.IsNullOrEmpty(user.PasswordHash) || string.IsNullOrEmpty(dto.Password)
            || !_passwordHasher.Verify(dto.Password, user.PasswordHash))
            throw new UnauthorizedException("Invalid username or password.");

        return await IssueTokensAsync(user);
    }

    // Signs in with a Google ID token. The account is found by its Google
    // id; failing that, an account with the same verified email address is
    // linked to Google; otherwise a new account is made.
    public async Task<AuthResponseDto> GoogleLoginAsync(GoogleLoginDto dto)
    {
        if (!_google.IsConfigured)
            throw new InvalidOperationException("Google sign-in is not set up.");

        var identity = await _google.ValidateAsync(dto.IdToken ?? "");
        if (identity is null)
            throw new UnauthorizedException("Google sign-in failed. Try again.");

        var user = await _userRepository.GetByGoogleSubjectAsync(identity.Subject);
        if (user is not null)
            return await IssueTokensAsync(user);

        // Only an address Google has verified may take over an account.
        if (!identity.EmailVerified)
            throw new UnauthorizedException("Your Google email address is not verified.");

        user = await _userRepository.GetByEmailAsync(identity.Email);
        if (user is not null)
        {
            if (user.GoogleSubject is not null)
                throw new UnauthorizedException("This email is linked to another Google account.");

            user.GoogleSubject = identity.Subject;
            await _userRepository.UpdateAsync(user);
            return await IssueTokensAsync(user);
        }

        user = new User
        {
            Email = identity.Email.Trim(),
            Username = await UniqueUsernameAsync(identity.Email),
            Name = identity.Name?.Trim() ?? string.Empty,
            GoogleSubject = identity.Subject,
            CreatedAt = DateTime.UtcNow
        };
        await _userRepository.AddAsync(user);
        return await IssueTokensAsync(user);
    }

    // A username from the email's local part ("anna.k" from anna.k@gmail.com),
    // with a number added when it is taken.
    private async Task<string> UniqueUsernameAsync(string email)
    {
        var local = email.Split('@')[0].ToLowerInvariant();
        var name = UsernameUnsafe().Replace(local, "");
        if (name.Length > 20)
            name = name[..20];
        if (name.Length < 3)
            name = "reader";

        if (!await _userRepository.ExistsByUsernameAsync(name))
            return name;

        for (var i = 0; i < 20; i++)
        {
            var candidate = $"{name}{RandomNumberGenerator.GetInt32(1000, 10000)}";
            if (!await _userRepository.ExistsByUsernameAsync(candidate))
                return candidate;
        }

        return $"{name}{Guid.NewGuid():N}"[..32];
    }

    [GeneratedRegex("[^a-z0-9._-]")]
    private static partial Regex UsernameUnsafe();

    public async Task<AuthResponseDto> RefreshAsync(string refreshToken)
    {
        var stored = await _refreshTokenRepository.GetByTokenAsync(HashToken(refreshToken));

        if (stored is null || stored.IsRevoked || stored.ExpiresAt < DateTime.UtcNow)
            throw new UnauthorizedException("Invalid or expired refresh token.");

        // Rotation: revoke the old token before issuing a new pair.
        stored.IsRevoked = true;
        await _refreshTokenRepository.UpdateAsync(stored);

        var user = await _userRepository.GetByIdAsync(stored.UserId);
        if (user is null)
            throw new UnauthorizedException("User no longer exists.");

        return await IssueTokensAsync(user);
    }

    public async Task LogoutAsync(string refreshToken)
    {
        var stored = await _refreshTokenRepository.GetByTokenAsync(HashToken(refreshToken));
        if (stored is not null && !stored.IsRevoked)
        {
            stored.IsRevoked = true;
            await _refreshTokenRepository.UpdateAsync(stored);
        }
    }

    public async Task CompleteOnboardingAsync(OnboardingDto dto)
    {
        var user = await _userRepository.GetByIdAsync(_currentUser.UserId);
        if (user is null)
            throw new NotFoundException("User not found.");

        user.Name = dto.Name;
        user.HasOnboarded = true;
        await _userRepository.UpdateAsync(user);
    }

    // ---- The signed-in user's account ----

    public async Task<AccountDto> GetAsync()
    {
        var user = await CurrentUserAsync();
        return new AccountDto(user.Username, user.Email, user.Name,
            HasPassword: !string.IsNullOrEmpty(user.PasswordHash),
            GoogleLinked: user.GoogleSubject is not null);
    }

    public async Task<AuthResponseDto> ChangePasswordAsync(ChangePasswordDto dto)
    {
        var user = await CurrentUserAsync();
        if (!string.IsNullOrEmpty(user.PasswordHash)
            && (string.IsNullOrEmpty(dto.CurrentPassword) || !_passwordHasher.Verify(dto.CurrentPassword, user.PasswordHash)))
            throw new UnauthorizedException("Your current password is wrong.");
        if (string.IsNullOrEmpty(dto.NewPassword) || dto.NewPassword.Length < MinPasswordLength)
            throw new ArgumentException($"Use at least {MinPasswordLength} characters for your new password.");

        user.PasswordHash = _passwordHasher.Hash(dto.NewPassword);
        await _userRepository.UpdateAsync(user);

        // A changed password signs out every other device, and removes keys
        // for AI tools, which someone with a stolen session could have made.
        await _refreshTokenRepository.RevokeAllForUserAsync(user.Id);
        await _apiKeys.DeleteAllForUserAsync(user.Id);
        return await IssueTokensAsync(user);
    }

    public async Task LinkGoogleAsync(GoogleLoginDto dto)
    {
        if (!_google.IsConfigured)
            throw new InvalidOperationException("Google sign-in is not set up.");

        var user = await CurrentUserAsync();
        if (user.GoogleSubject is not null)
            throw new ConflictException("Google is already connected to your account.");

        var identity = await _google.ValidateAsync(dto.IdToken ?? "");
        if (identity is null)
            throw new UnauthorizedException("Google sign-in failed. Try again.");

        var owner = await _userRepository.GetByGoogleSubjectAsync(identity.Subject);
        if (owner is not null)
            throw new ConflictException("That Google account is already connected to another Selah account.");

        user.GoogleSubject = identity.Subject;
        await _userRepository.UpdateAsync(user);
    }

    public async Task UnlinkGoogleAsync()
    {
        var user = await CurrentUserAsync();
        if (user.GoogleSubject is null)
            return;
        // Without a password, removing Google would leave no way to sign in.
        if (string.IsNullOrEmpty(user.PasswordHash))
            throw new ArgumentException("Set a password before you disconnect Google, so you can still log in.");

        user.GoogleSubject = null;
        await _userRepository.UpdateAsync(user);
    }

    // Deletes the account and everything in it (notes, boards, books,
    // highlights, reading history, sessions) through the database's cascades.
    public async Task DeleteAsync(DeleteAccountDto dto)
    {
        var user = await CurrentUserAsync();
        if (!string.IsNullOrEmpty(user.PasswordHash))
        {
            if (string.IsNullOrEmpty(dto.Password) || !_passwordHasher.Verify(dto.Password, user.PasswordHash))
                throw new UnauthorizedException("Your password is wrong.");
        }
        else if (!string.Equals(dto.ConfirmUsername?.Trim(), user.Username, StringComparison.Ordinal))
        {
            throw new ArgumentException("Type your username to confirm.");
        }

        await _userRepository.DeleteAsync(user);
    }

    private async Task<User> CurrentUserAsync()
        => await _userRepository.GetByIdAsync(_currentUser.UserId)
           ?? throw new NotFoundException("Account not found.");

    private async Task<AuthResponseDto> IssueTokensAsync(User user)
    {
        var accessToken = GenerateAccessToken(user);
        var refreshToken = GenerateRefreshToken();

        await _refreshTokenRepository.AddAsync(new RefreshToken
        {
            // Only a hash is stored, so a leaked database cannot be used to mint sessions.
            Token = HashToken(refreshToken),
            UserId = user.Id,
            ExpiresAt = DateTime.UtcNow.AddDays(_jwtSettings.RefreshTokenExpiryDays),
            CreatedAt = DateTime.UtcNow,
            IsRevoked = false
        });

        return new AuthResponseDto(accessToken, refreshToken);
    }

    private string GenerateAccessToken(User user)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_jwtSettings.Secret));
        var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var claims = new[]
        {
            new Claim(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new Claim(JwtRegisteredClaimNames.UniqueName, user.Username),
            new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
        };

        var token = new JwtSecurityToken(
            issuer: _jwtSettings.Issuer,
            audience: _jwtSettings.Audience,
            claims: claims,
            expires: DateTime.UtcNow.AddMinutes(_jwtSettings.AccessTokenExpiryMinutes),
            signingCredentials: credentials);

        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    private static string HashToken(string token)
        => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));

    private static string GenerateRefreshToken()
    {
        var bytes = new byte[64];
        RandomNumberGenerator.Fill(bytes);
        return Convert.ToBase64String(bytes);
    }
}