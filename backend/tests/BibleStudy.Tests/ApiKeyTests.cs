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
}
