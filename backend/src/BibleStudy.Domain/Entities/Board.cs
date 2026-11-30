namespace BibleStudy.Domain.Entities;

// A board collects notes and lays them out on a canvas.
//   Kind Board: made by the user around a subject ("Human Nature").
//     Bible/Library boards mix books within that workspace; Shared boards mix both.
//   Kind Book: one per book, created and filled automatically ("Romans").
//     A Bible book board has BookRef; a Library book board has LibraryBookId.
public class Board
{
    public int Id { get; set; }
    public Workspace Workspace { get; set; } = Workspace.Shared;
    public BoardKind Kind { get; set; } = BoardKind.Board;

    // The book a Book board is for: a USFM id (ROM) for the Bible.
    public string? BookRef { get; set; }

    // The library book a Library Book board is for. Deleted with the book.
    public int? LibraryBookId { get; set; }
    public LibraryBook? LibraryBook { get; set; }

    public string Name { get; set; } = string.Empty;

    // Trimmed, upper-cased Name. Unique per user, so names are unique
    // regardless of case and can be looked up exactly.
    public string NormalizedName { get; set; } = string.Empty;

    public string? Description { get; set; }
    public DateTime CreatedAt { get; set; }

    public int UserId { get; set; }
    public User User { get; set; } = null!;

    public ICollection<BoardNote> BoardNotes { get; set; } = new List<BoardNote>();
    public ICollection<CanvasElement> CanvasElements { get; set; } = new List<CanvasElement>();

    public static string Normalize(string name) => name.Trim().ToUpperInvariant();

    // Whether a note may be placed on this board by the user.
    public bool Accepts(Note note) => Kind == BoardKind.Board
        && (Workspace == Workspace.Shared || note.Workspace == Workspace);
}
