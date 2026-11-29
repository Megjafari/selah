namespace BibleStudy.Domain.Entities;

// A book in the user's library, usually found through Open Library.
// Each book gets its own canvas (a Book board) and can hold notes.
public class LibraryBook
{
    public int Id { get; set; }

    // Open Library work id, e.g. OL45883W. Null for books added by hand.
    public string? OpenLibraryKey { get; set; }

    public string Title { get; set; } = string.Empty;

    // Display text, e.g. "C.S. Lewis" or "Will Durant, Ariel Durant".
    public string? Authors { get; set; }

    // Open Library cover id; the client builds the image URL from it.
    public int? CoverId { get; set; }
    public int? FirstPublishYear { get; set; }
    public int? PageCount { get; set; }

    public ReadingStatus Status { get; set; } = ReadingStatus.WantToRead;

    // 1 to 5 stars, or null when not rated.
    public int? Rating { get; set; }

    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }

    // Set when the status first becomes Finished; cleared if it moves back.
    public DateTime? FinishedAt { get; set; }

    public int UserId { get; set; }
    public User User { get; set; } = null!;

    public ICollection<Note> Notes { get; set; } = new List<Note>();
}
