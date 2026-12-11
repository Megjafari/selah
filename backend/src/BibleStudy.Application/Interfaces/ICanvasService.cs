using BibleStudy.Application.DTOs;

namespace BibleStudy.Application.Interfaces;

public interface ICanvasService
{
    Task<IReadOnlyList<CanvasElementDto>> GetElementsAsync(int boardId);
    Task SaveElementsAsync(int boardId, SaveCanvasElementsDto dto);
    Task<IReadOnlyList<CanvasElementDto>> DrawGraphAsync(int boardId, DrawGraphDto dto);
}
