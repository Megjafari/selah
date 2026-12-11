using BibleStudy.Application.Auth;
using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Domain.Entities;
using BibleStudy.Infrastructure.Auth;
using Microsoft.Extensions.Options;
using NSubstitute;

namespace BibleStudy.Tests;

public class AccountTests
{
    private readonly IUserRepository _users = Substitute.For<IUserRepository>();
    private readonly IRefreshTokenRepository _tokens = Substitute.For<IRefreshTokenRepository>();
    private readonly IApiKeyRepository _apiKeys = Substitute.For<IApiKeyRepository>();
    private readonly IGoogleTokenValidator _google = Substitute.For<IGoogleTokenValidator>();
    private readonly PasswordHasher _hasher = new();
    private readonly AuthService _service;
    private const int Me = 7;

    public AccountTests()
    {
        var currentUser = Substitute.For<ICurrentUser>();
        currentUser.UserId.Returns(Me);
        _google.IsConfigured.Returns(true);
        var jwt = Options.Create(new JwtSettings
        {
            Secret = new string('k', 48),
            Issuer = "t",
            Audience = "t",
            AccessTokenExpiryMinutes = 15,
            RefreshTokenExpiryDays = 7
        });
        _service = new AuthService(_users, _tokens, _hasher, jwt, currentUser, _google, _apiKeys);
    }

    private User Account(string? password = "old-password", string? google = null)
    {
        var user = new User
        {
            Id = Me,
            Username = "anna",
            Email = "anna@example.com",
            PasswordHash = password is null ? "" : _hasher.Hash(password),
            GoogleSubject = google
        };
        _users.GetByIdAsync(Me).Returns(user);
        return user;
    }

    [Fact]
    public async Task Get_SaysHowTheAccountSignsIn()
    {
        Account(password: null, google: "g-1");

        var account = await _service.GetAsync();

        Assert.False(account.HasPassword);
        Assert.True(account.GoogleLinked);
        Assert.Equal("anna", account.Username);
    }

    [Fact]
    public async Task ChangePassword_NeedsTheCurrentOne_AndSignsOutOtherSessions()
    {
        var user = Account();

        await Assert.ThrowsAsync<UnauthorizedException>(
            () => _service.ChangePasswordAsync(new ChangePasswordDto("wrong", "new-password")));

        var tokens = await _service.ChangePasswordAsync(new ChangePasswordDto("old-password", "new-password"));

        Assert.True(_hasher.Verify("new-password", user.PasswordHash));
        await _tokens.Received(1).RevokeAllForUserAsync(Me);
        await _apiKeys.Received(1).DeleteAllForUserAsync(Me);
        Assert.False(string.IsNullOrEmpty(tokens.RefreshToken));
    }

    [Fact]
    public async Task ChangePassword_LetsAGoogleOnlyAccountSetItsFirstPassword()
    {
        var user = Account(password: null, google: "g-1");

        await _service.ChangePasswordAsync(new ChangePasswordDto(null, "first-password"));

        Assert.True(_hasher.Verify("first-password", user.PasswordHash));
    }

    [Fact]
    public async Task ChangePassword_RejectsAShortPassword()
    {
        Account();
        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.ChangePasswordAsync(new ChangePasswordDto("old-password", "short")));
    }

    [Fact]
    public async Task LinkGoogle_ConnectsAnUnusedGoogleAccount()
    {
        var user = Account();
        _google.ValidateAsync("token").Returns(new GoogleIdentity("g-1", "other@gmail.com", true, null));

        await _service.LinkGoogleAsync(new GoogleLoginDto("token"));

        Assert.Equal("g-1", user.GoogleSubject);
        await _users.Received(1).UpdateAsync(user);
    }

    [Fact]
    public async Task LinkGoogle_RefusesAGoogleAccountUsedByAnotherSelahAccount()
    {
        Account();
        _google.ValidateAsync("token").Returns(new GoogleIdentity("g-1", "x@gmail.com", true, null));
        _users.GetByGoogleSubjectAsync("g-1").Returns(new User { Id = 99 });

        await Assert.ThrowsAsync<ConflictException>(() => _service.LinkGoogleAsync(new GoogleLoginDto("token")));
    }

    [Fact]
    public async Task UnlinkGoogle_NeedsAPassword_SoTheAccountKeepsAWayIn()
    {
        Account(password: null, google: "g-1");
        await Assert.ThrowsAsync<ArgumentException>(() => _service.UnlinkGoogleAsync());

        var user = Account(google: "g-1");
        await _service.UnlinkGoogleAsync();
        Assert.Null(user.GoogleSubject);
    }

    [Fact]
    public async Task Delete_NeedsThePassword()
    {
        var user = Account();

        await Assert.ThrowsAsync<UnauthorizedException>(() => _service.DeleteAsync(new DeleteAccountDto("wrong")));
        await _users.DidNotReceive().DeleteAsync(Arg.Any<User>());

        await _service.DeleteAsync(new DeleteAccountDto("old-password"));
        await _users.Received(1).DeleteAsync(user);
    }

    [Fact]
    public async Task Delete_ForAGoogleOnlyAccount_NeedsTheUsernameTyped()
    {
        var user = Account(password: null, google: "g-1");

        await Assert.ThrowsAsync<ArgumentException>(() => _service.DeleteAsync(new DeleteAccountDto(ConfirmUsername: "ann")));
        await _service.DeleteAsync(new DeleteAccountDto(ConfirmUsername: "anna"));

        await _users.Received(1).DeleteAsync(user);
    }
}
