namespace BibleStudy.Domain.Entities;

// A shape, text or other drawing on a board's canvas. The id is made by the
// client, so a new element can be saved, undone and redone without a round
// trip. Style and content (colours, text, font size...) live in Data as a
// small JSON object that the client owns.
public class CanvasElement
{
    public Guid Id { get; set; }

    public int BoardId { get; set; }
    public Board Board { get; set; } = null!;

    public CanvasElementType Type { get; set; }

    // Top-left corner and size in canvas units.
    public double X { get; set; }
    public double Y { get; set; }
    public double Width { get; set; }
    public double Height { get; set; }

    // Stacking order among the board's elements; higher is drawn on top.
    public int Z { get; set; }

    public string Data { get; set; } = "{}";

    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
}
