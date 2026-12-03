namespace BibleStudy.Domain.Entities;

// A book in the user's library, usually found through Google Books (older
// books came from Open Library).
// Each book gets its own canvas (a Book board) and can hold notes.
public class LibraryBook
{
    public int Id { get; set; }

    // Open Library work id, e.g. OL45883W. Null for books added by hand.
    public string? OpenLibraryKey { get; set; }

    // Google Books volume id, e.g. zyTCAlFPjgYC: one edition of the book.
    public string? GoogleBooksId { get; set; }

    public string Title { get; set; } = string.Empty;

    // Display text, e.g. "C.S. Lewis" or "Will Durant, Ariel Durant".
    public string? Authors { get; set; }

    // Open Library cover id; the client builds the image URL from it.
    public int? CoverId { get; set; }

    // Google Books cover image (https, books.google.com).
    public string? CoverUrl { get; set; }

    public string? Publisher { get; set; }

    // Plain text, from the book's listing.
    public string? Description { get; set; }

    // Display text, e.g. "Religion, Christian Life".
    public string? Categories { get; set; }

    // When the description was last looked up for a book that had none,
    // so it is not looked up on every visit.
    public DateTime? DetailsCheckedAt { get; set; }
    public int? FirstPublishYear { get; set; }
    public int? PageCount { get; set; }

    public ReadingStatus Status { get; set; } = ReadingStatus.WantToRead;

    // 1 to 5 stars, or null when not rated.
    // 0.5 to 5, in half stars.
    public decimal? Rating { get; set; }

    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }

    // Set when the status first becomes Finished; cleared if it moves back.
    public DateTime? FinishedAt { get; set; }

    // Where the user put the book on its shelf (0 = first), or null for
    // the default place: before the placed books, newest first. Cleared
    // when the book moves to another shelf.
    public int? ShelfPosition { get; set; }

    public int UserId { get; set; }
    public User User { get; set; } = null!;

    public ICollection<Note> Notes { get; set; } = new List<Note>();
}
