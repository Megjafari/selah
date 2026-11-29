namespace BibleStudy.Domain.Entities;

// A user-defined theme ("Human Nature", "Grace") that collects notes from any
// source. Boards are always free themes, never tied to a specific book.
public class Board
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;

    // Trimmed, upper-cased Name. Unique per user, so names are unique
    // regardless of case and can be looked up exactly.
    public string NormalizedName { get; set; } = string.Empty;

    public string? Description { get; set; }
    public DateTime CreatedAt { get; set; }

    public int UserId { get; set; }
    public User User { get; set; } = null!;

    public ICollection<BoardNote> BoardNotes { get; set; } = new List<BoardNote>();

    public static string Normalize(string name) => name.Trim().ToUpperInvariant();
}
