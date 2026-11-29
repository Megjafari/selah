namespace BibleStudy.Domain.Entities;

// Link between a board and a note. Deleting either side removes only the link.
public class BoardNote
{
    public int BoardId { get; set; }
    public Board Board { get; set; } = null!;

    public int NoteId { get; set; }
    public Note Note { get; set; } = null!;

    public DateTime AddedAt { get; set; }
}
