namespace BibleStudy.Application.DTOs;

public record BoardDto(
    int Id,
    string Name,
    string? Description,
    DateTime CreatedAt,
    int NoteCount);

public record CreateBoardDto(string Name, string? Description = null);

public record UpdateBoardDto(string Name, string? Description = null);
