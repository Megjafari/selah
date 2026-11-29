namespace BibleStudy.Domain.Entities;

// Link between a board and a note. Deleting either side removes only the link.
public class BoardNote
{
    public int BoardId { get; set; }
    public Board Board { get; set; } = null!;

    public int NoteId { get; set; }
    public Note Note { get; set; } = null!;

    public DateTime AddedAt { get; set; }

    // Where the note's card sits on this board's canvas. Null until the user
    // places it; the same note can sit in different places on different boards.
    public double? X { get; set; }
    public double? Y { get; set; }
}
