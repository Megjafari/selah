namespace BibleStudy.Domain.Entities;

// Free-form things drawn on a board's canvas, next to its note cards.
// Draw is a freehand pen stroke; its points are kept in the element's data.
// Arrows and images are added later as further types.
public enum CanvasElementType
{
    Text,
    Rectangle,
    Ellipse,
    Diamond,
    Draw
}
