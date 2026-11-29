using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.DTOs;

// Book: the Bible book a Book board is for (a USFM id such as ROM);
// LibraryBookId: the library book a Library Book board is for.
public record BoardDto(
    int Id,
    string Name,
    string? Description,
    DateTime CreatedAt,
    int NoteCount,
    Workspace Workspace,
    BoardKind Kind,
    string? Book,
    int? LibraryBookId = null);

// Workspace defaults to Shared. Book boards are created automatically.
public record CreateBoardDto(string Name, string? Description = null, Workspace? Workspace = null);

public record BoardQuery(Workspace? Workspace = null, BoardKind? Kind = null);

public record UpdateBoardDto(string Name, string? Description = null);

public record BoardNotePositionDto(int NoteId, double X, double Y);

public record UpdateBoardLayoutDto(IReadOnlyList<BoardNotePositionDto> Positions);
