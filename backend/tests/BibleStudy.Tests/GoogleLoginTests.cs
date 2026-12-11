using BibleStudy.Application.Auth;
using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Domain.Entities;
using BibleStudy.Infrastructure.Auth;
using Microsoft.Extensions.Options;
using NSubstitute;

namespace BibleStudy.Tests;

public class GoogleLoginTests
{
    private readonly IUserRepository _users = Substitute.For<IUserRepository>();
    private readonly IRefreshTokenRepository _tokens = Substitute.For<IRefreshTokenRepository>();
    private readonly IGoogleTokenValidator _google = Substitute.For<IGoogleTokenValidator>();
    private readonly AuthService _service;

    private static readonly GoogleIdentity Anna = new("google-123", "Anna.K@gmail.com", true, "Anna K");

    public GoogleLoginTests()
    {
        _google.IsConfigured.Returns(true);
        _users.AddAsync(Arg.Any<User>()).Returns(call =>
        {
            var user = call.Arg<User>();
            user.Id = 42;
            return user;
        });
        var jwt = Options.Create(new JwtSettings
        {
            Secret = new string('k', 48),
            Issuer = "test",
            Audience = "test",
            AccessTokenExpiryMinutes = 15,
            RefreshTokenExpiryDays = 7
        });
        _service = new AuthService(_users, _tokens, new PasswordHasher(), jwt, Substitute.For<ICurrentUser>(), _google, Substitute.For<IApiKeyRepository>());
    }

    private Task<AuthResponseDto> SignIn(GoogleIdentity? identity)
    {
        _google.ValidateAsync("token").Returns(identity);
        return _service.GoogleLoginAsync(new GoogleLoginDto("token"));
    }

    [Fact]
    public async Task CreatesAnAccount_ForANewGoogleUser()
    {
        var tokens = await SignIn(Anna);

        Assert.False(string.IsNullOrEmpty(tokens.AccessToken));
        Assert.False(string.IsNullOrEmpty(tokens.RefreshToken));
        await _users.Received(1).AddAsync(Arg.Is<User>(u =>
            u.GoogleSubject == "google-123" && u.Email == "Anna.K@gmail.com" && u.Username == "anna.k"
            && u.Name == "Anna K" && u.PasswordHash == ""));
    }

    [Fact]
    public async Task AddsANumber_WhenTheUsernameIsTaken()
    {
        _users.ExistsByUsernameAsync("anna.k").Returns(true);

        await SignIn(Anna);

        await _users.Received(1).AddAsync(Arg.Is<User>(u =>
            u.Username.StartsWith("anna.k") && u.Username.Length == "anna.k".Length + 4));
    }

    [Fact]
    public async Task SignsInAReturningGoogleUser_WithoutCreatingAnother()
    {
        _users.GetByGoogleSubjectAsync("google-123").Returns(new User { Id = 7, Username = "anna", GoogleSubject = "google-123" });

        await SignIn(Anna);

        await _users.DidNotReceive().AddAsync(Arg.Any<User>());
        await _users.DidNotReceive().UpdateAsync(Arg.Any<User>());
    }

    [Fact]
    public async Task LinksAnExistingAccount_WithTheSameVerifiedEmail()
    {
        var existing = new User { Id = 7, Username = "anna", Email = "anna.k@gmail.com", PasswordHash = "hash" };
        _users.GetByEmailAsync("Anna.K@gmail.com").Returns(existing);

        await SignIn(Anna);

        Assert.Equal("google-123", existing.GoogleSubject);
        await _users.Received(1).UpdateAsync(existing);
        await _users.DidNotReceive().AddAsync(Arg.Any<User>());
    }

    [Fact]
    public async Task DoesNotLink_AnUnverifiedEmail()
    {
        _users.GetByEmailAsync(Arg.Any<string>()).Returns(new User { Id = 7, Email = "anna.k@gmail.com" });

        await Assert.ThrowsAsync<UnauthorizedException>(() => SignIn(Anna with { EmailVerified = false }));
        await _users.DidNotReceive().UpdateAsync(Arg.Any<User>());
        await _users.DidNotReceive().AddAsync(Arg.Any<User>());
    }

    [Fact]
    public async Task DoesNotTakeOver_AnAccountLinkedToAnotherGoogleAccount()
    {
        _users.GetByEmailAsync(Arg.Any<string>()).Returns(new User { Id = 7, Email = "anna.k@gmail.com", GoogleSubject = "google-999" });

        await Assert.ThrowsAsync<UnauthorizedException>(() => SignIn(Anna));
        await _users.DidNotReceive().UpdateAsync(Arg.Any<User>());
    }

    [Fact]
    public async Task RejectsAnInvalidToken()
    {
        await Assert.ThrowsAsync<UnauthorizedException>(() => SignIn(null));
        await _users.DidNotReceive().AddAsync(Arg.Any<User>());
    }

    [Fact]
    public async Task SaysSo_WhenGoogleSignInIsNotSetUp()
    {
        _google.IsConfigured.Returns(false);

        await Assert.ThrowsAsync<InvalidOperationException>(() => SignIn(Anna));
    }

    [Fact]
    public async Task PasswordLogin_ToAGoogleOnlyAccount_IsRefusedNotAnError()
    {
        _users.GetByUsernameAsync("anna").Returns(new User { Id = 7, Username = "anna", PasswordHash = "" });

        await Assert.ThrowsAsync<UnauthorizedException>(
            () => _service.LoginAsync(new LoginDto("anna", "anything-long")));
    }

    [Fact]
    public async Task Validator_IsOff_WithoutAClientId_AndRejectsGarbage()
    {
        var config = Substitute.For<Microsoft.Extensions.Configuration.IConfiguration>();
        config["Google:ClientId"].Returns(" ");
        Assert.False(new GoogleTokenValidator(config).IsConfigured);

        config["Google:ClientId"].Returns("123.apps.googleusercontent.com");
        var validator = new GoogleTokenValidator(config);
        Assert.True(validator.IsConfigured);
        Assert.Null(await validator.ValidateAsync("not-a-jwt"));
    }

    [Fact]
    public async Task PasswordLogin_AcceptsTheEmailAddressToo()
    {
        var user = new User { Id = 7, Username = "anna", Email = "anna@example.com", PasswordHash = new PasswordHasher().Hash("correct-horse") };
        _users.GetByEmailAsync("anna@example.com").Returns(user);

        var tokens = await _service.LoginAsync(new LoginDto(" anna@example.com ", "correct-horse"));

        Assert.False(string.IsNullOrEmpty(tokens.AccessToken));
        await Assert.ThrowsAsync<UnauthorizedException>(
            () => _service.LoginAsync(new LoginDto("anna@example.com", "wrong-password")));
    }
}
