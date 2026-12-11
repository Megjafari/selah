namespace BibleStudy.Application.DTOs;

public record ApiKeyDto(int Id, string Name, DateTime CreatedAt);

public record CreateApiKeyDto(string? Name);

// Key: the key itself, returned only when it is made.
public record CreatedApiKeyDto(int Id, string Name, DateTime CreatedAt, string Key);
