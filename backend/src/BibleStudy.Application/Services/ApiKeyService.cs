using System.Security.Cryptography;
using System.Text;
using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.Services;

// Keys for AI tools such as an MCP server, so they can act for the user
// without a password. What a key may do is limited in the API (ApiKeyAccess).
public class ApiKeyService : IApiKeyService
{
    // Marks a key, so the API can tell it from a sign-in token.
    public const string Prefix = "selah_";
    public const int MaxKeysPerUser = 10;
    public const int MaxNameLength = 50;

    private readonly IApiKeyRepository _keys;
    private readonly ICurrentUser _currentUser;

    public ApiKeyService(IApiKeyRepository keys, ICurrentUser currentUser)
    {
        _keys = keys;
        _currentUser = currentUser;
    }

    public static string Hash(string key)
        => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(key)));

    public async Task<IReadOnlyList<ApiKeyDto>> GetAllAsync()
        => (await _keys.GetByUserAsync(_currentUser.UserId)).Select(ToDto).ToList();

    public async Task<CreatedApiKeyDto> CreateAsync(CreateApiKeyDto dto)
    {
        var name = dto.Name?.Trim() ?? "";
        if (name.Length == 0 || name.Length > MaxNameLength)
            throw new ArgumentException($"Give the key a name of at most {MaxNameLength} characters.");
        var userId = _currentUser.UserId;
        if ((await _keys.GetByUserAsync(userId)).Count >= MaxKeysPerUser)
            throw new ArgumentException($"You can have at most {MaxKeysPerUser} keys. Remove one you no longer use.");

        var key = Prefix + Convert.ToBase64String(RandomNumberGenerator.GetBytes(32))
            .TrimEnd('=').Replace('+', '-').Replace('/', '_');
        var apiKey = await _keys.AddAsync(new ApiKey
        {
            UserId = userId,
            Name = name,
            KeyHash = Hash(key),
            CreatedAt = DateTime.UtcNow,
        });
        return new CreatedApiKeyDto(apiKey.Id, apiKey.Name, apiKey.CreatedAt, key);
    }

    public async Task DeleteAsync(int id)
    {
        var key = await _keys.GetByIdAsync(id);
        if (key is null || key.UserId != _currentUser.UserId)
            throw new NotFoundException($"Key with id {id} was not found.");
        await _keys.DeleteAsync(key);
    }

    private static ApiKeyDto ToDto(ApiKey k) => new(k.Id, k.Name, k.CreatedAt);
}
