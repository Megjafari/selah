namespace BibleStudy.Domain.Entities;

// A key the user made for an AI tool (e.g. an MCP server). Only a hash of
// the key is kept; the key itself is shown once, when it is made.
public class ApiKey
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public User User { get; set; } = null!;

    public string Name { get; set; } = string.Empty;
    public string KeyHash { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
}
