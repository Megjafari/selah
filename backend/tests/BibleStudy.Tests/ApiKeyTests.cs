using BibleStudy.Api.Auth;
using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Application.Services;
using BibleStudy.Domain.Entities;
using NSubstitute;

namespace BibleStudy.Tests;

public class ApiKeyTests
{
    private readonly IApiKeyRepository _keys = Substitute.For<IApiKeyRepository>();
    private readonly ApiKeyService _service;

    public ApiKeyTests()
    {
        var currentUser = Substitute.For<ICurrentUser>();
        currentUser.UserId.Returns(1);
        _keys.GetByUserAsync(1).Returns([]);
        _keys.AddAsync(Arg.Any<ApiKey>()).Returns(call => call.Arg<ApiKey>());
        _service = new ApiKeyService(_keys, currentUser);
    }

    [Fact]
    public async Task CreateAsync_ReturnsTheKeyOnce_AndKeepsOnlyItsHash()
    {
        var created = await _service.CreateAsync(new CreateApiKeyDto(" Claude Desktop "));

        Assert.StartsWith("selah_", created.Key);
        Assert.True(created.Key.Length > 40);
        Assert.Equal("Claude Desktop", created.Name);
        await _keys.Received(1).AddAsync(Arg.Is<ApiKey>(k =>
            k.UserId == 1 && k.KeyHash == ApiKeyService.Hash(created.Key) && !k.KeyHash.Contains(created.Key)));
        Assert.False(created.FullAccess);
    }

    [Fact]
    public async Task CreateAsync_MakesAFullAccessKey_WhenAsked()
    {
        var created = await _service.CreateAsync(new CreateApiKeyDto("Claude", FullAccess: true));

        Assert.True(created.FullAccess);
        await _keys.Received(1).AddAsync(Arg.Is<ApiKey>(k => k.FullAccess));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("  ")]
    [InlineData("a name that is far too long for a key, over fifty characters")]
    public async Task CreateAsync_NeedsAShortName(string? name)
    {
        await Assert.ThrowsAsync<ArgumentException>(() => _service.CreateAsync(new CreateApiKeyDto(name)));
    }

    [Fact]
    public async Task CreateAsync_StopsAtTheMostKeysPerUser()
    {
        _keys.GetByUserAsync(1).Returns(Enumerable.Range(0, ApiKeyService.MaxKeysPerUser).Select(i => new ApiKey { Id = i, UserId = 1 }).ToList());
        await Assert.ThrowsAsync<ArgumentException>(() => _service.CreateAsync(new CreateApiKeyDto("one more")));
    }

    [Fact]
    public async Task DeleteAsync_RefusesSomeoneElsesKey()
    {
        _keys.GetByIdAsync(5).Returns(new ApiKey { Id = 5, UserId = 2 });
        await Assert.ThrowsAsync<NotFoundException>(() => _service.DeleteAsync(5));
        await _keys.DidNotReceive().DeleteAsync(Arg.Any<ApiKey>());
    }

    [Theory]
    [InlineData(null, 90)]
    [InlineData(30, 30)]
    [InlineData(365, 365)]
    public async Task CreateAsync_SetsWhenTheKeyExpires(int? days, int expected)
    {
        var created = await _service.CreateAsync(new CreateApiKeyDto("tool", days));
        Assert.Equal(expected, (created.ExpiresAt - created.CreatedAt).TotalDays, 0.001);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(7)]
    [InlineData(3650)]
    public async Task CreateAsync_RefusesOtherLifetimes(int days)
    {
        await Assert.ThrowsAsync<ArgumentException>(() => _service.CreateAsync(new CreateApiKeyDto("tool", days)));
    }

    private static readonly DateTime Now = new(2026, 12, 11, 12, 0, 0, DateTimeKind.Utc);

    private ApiKey Stored(DateTime expires, DateTime? lastUsed = null)
    {
        var key = new ApiKey { Id = 7, UserId = 1, ExpiresAt = expires, LastUsedAt = lastUsed };
        _keys.GetByHashAsync(ApiKeyService.Hash("selah_abc")).Returns(key);
        return key;
    }

    [Fact]
    public async Task FindValidAsync_AcceptsALiveKey_AndNotesItsUse()
    {
        var key = Stored(Now.AddDays(1));
        Assert.Same(key, await ApiKeyService.FindValidAsync(_keys, "selah_abc", Now));
        await _keys.Received(1).MarkUsedAsync(7, Now);
    }

    [Fact]
    public async Task FindValidAsync_NotesUseAtMostHourly()
    {
        Stored(Now.AddDays(1), lastUsed: Now.AddMinutes(-20));
        Assert.NotNull(await ApiKeyService.FindValidAsync(_keys, "selah_abc", Now));
        await _keys.DidNotReceive().MarkUsedAsync(Arg.Any<int>(), Arg.Any<DateTime>());
    }

    [Fact]
    public async Task FindValidAsync_RefusesExpiredAndUnknownKeys()
    {
        Stored(Now);
        Assert.Null(await ApiKeyService.FindValidAsync(_keys, "selah_abc", Now));
        Assert.Null(await ApiKeyService.FindValidAsync(_keys, "selah_other", Now));
        await _keys.DidNotReceive().MarkUsedAsync(Arg.Any<int>(), Arg.Any<DateTime>());
    }

    [Theory]
    [InlineData("GET", "/api/boards", true)]
    [InlineData("GET", "/api/notes", true)]
    [InlineData("GET", "/api/boards/3/elements", true)]
    [InlineData("POST", "/api/boards/3/graph", true)]
    [InlineData("PUT", "/api/boards/3/elements", false)]
    [InlineData("HEAD", "/api/apikeys", false)]
    [InlineData("GET", "/api/apikeys", false)]
    [InlineData("GET", "/api/ApiKeys", false)]
    [InlineData("POST", "/api/apikeys", false)]
    [InlineData("GET", "/api/account", false)]
    [InlineData("PUT", "/api/account/password", false)]
    [InlineData("DELETE", "/api/notes/4", false)]
    [InlineData("DELETE", "/api/boards/3", false)]
    [InlineData("POST", "/api/notes", false)]
    [InlineData("PUT", "/api/boards/3", false)]
    [InlineData("POST", "/api/boards/3/graph/../../4", false)]
    [InlineData("PUT", "/api/boards/3/layout", false)]
    public void Access_LetsAKeyOnlyReadAndDraw(string method, string path, bool allowed)
    {
        Assert.Equal(allowed, ApiKeyAccess.Allows(method, path));
    }

    [Theory]
    [InlineData("GET", "/api/notes", true)]
    [InlineData("POST", "/api/notes", true)]
    [InlineData("PUT", "/api/boards/3/elements", true)]
    [InlineData("DELETE", "/api/boards/3", true)]
    [InlineData("PATCH", "/api/notes/4", false)]
    [InlineData("GET", "/api/apikeys", false)]
    [InlineData("POST", "/api/apikeys", false)]
    [InlineData("DELETE", "/api/apikeys/1", false)]
    [InlineData("DELETE", "/api/account", false)]
    [InlineData("PUT", "/api/account/password", false)]
    [InlineData("POST", "/api/auth/logout", false)]
    [InlineData("DELETE", "/api/notes/../account", false)]
    public void Access_LetsAFullAccessKeyChangeThingsButNotTheAccount(string method, string path, bool allowed)
    {
        Assert.Equal(allowed, ApiKeyAccess.Allows(method, path, fullAccess: true));
    }
}
