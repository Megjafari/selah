namespace BibleStudy.Application.DTOs;

public record ApiKeyDto(int Id, string Name, DateTime CreatedAt, DateTime ExpiresAt, DateTime? LastUsedAt, bool FullAccess);

// ExpiresInDays: 30, 90 (the default) or 365. FullAccess: see ApiKey.
public record CreateApiKeyDto(string? Name, int? ExpiresInDays = null, bool FullAccess = false);

// Key: the key itself, returned only when it is made.
public record CreatedApiKeyDto(int Id, string Name, DateTime CreatedAt, DateTime ExpiresAt, bool FullAccess, string Key);
