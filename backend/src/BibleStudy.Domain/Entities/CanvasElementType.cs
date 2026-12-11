namespace BibleStudy.Domain.Entities;

// Free-form things drawn on a board's canvas, next to its note cards.
// Draw is a freehand pen stroke; its points are kept in the element's data.
// Arrow is a line from one point to another; its ends can be fastened to
// other elements (data.from and data.to hold their ids).
public enum CanvasElementType
{
    Text,
    Rectangle,
    Ellipse,
    Diamond,
    Draw,
    Arrow
}
