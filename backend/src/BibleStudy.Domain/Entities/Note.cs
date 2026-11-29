namespace BibleStudy.Domain.Entities;

public class Note
{
    public int Id { get; set; }
    public NoteKind Kind { get; set; } = NoteKind.Reflection;

    // Bible for notes on verses; standalone notes belong to where they were written.
    public Workspace Workspace { get; set; } = Workspace.Bible;
    public string Content { get; set; } = string.Empty;

    // Free-text source for quotes, e.g. "C.S. Lewis, Mere Christianity".
    // Does not require the book to exist anywhere in Selah.
    public string? Attribution { get; set; }

    // Optional Bible reference. Either all four are set or none are
    // (enforced in NoteService and by a check constraint in the database).
    // A note has at most one source; a library book reference will be added
    // later as another optional source.
    public string? Book { get; set; }
    public int? Chapter { get; set; }
    public int? StartVerse { get; set; }
    public int? EndVerse { get; set; }

    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }

    public int UserId { get; set; }
    public User User { get; set; } = null!;

    public ICollection<BoardNote> BoardNotes { get; set; } = new List<BoardNote>();

    public bool HasBibleReference => Book is not null;
}
