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
    public DateTime ExpiresAt { get; set; }
    // Off: the key can read and add drawings only. On: it can also change and
    // delete notes, boards, drawings, highlights and plans (never the account
    // or keys).
    public bool FullAccess { get; set; }
    // Updated at most once an hour, so a busy tool does not write on every call.
    public DateTime? LastUsedAt { get; set; }
}
