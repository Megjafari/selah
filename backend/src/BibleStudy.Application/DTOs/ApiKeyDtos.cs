namespace BibleStudy.Application.DTOs;

public record ApiKeyDto(int Id, string Name, DateTime CreatedAt, DateTime ExpiresAt, DateTime? LastUsedAt);

// ExpiresInDays: 30, 90 (the default) or 365.
public record CreateApiKeyDto(string? Name, int? ExpiresInDays = null);

// Key: the key itself, returned only when it is made.
public record CreatedApiKeyDto(int Id, string Name, DateTime CreatedAt, DateTime ExpiresAt, string Key);
