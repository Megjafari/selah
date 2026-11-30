using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.Interfaces;

public interface ICanvasElementRepository
{
    Task<IReadOnlyList<CanvasElement>> GetByBoardAsync(int boardId);

    // Tracked, from any board; the caller checks they belong to its board.
    Task<IReadOnlyList<CanvasElement>> GetByIdsAsync(IReadOnlyCollection<Guid> ids);

    Task<int> CountAsync(int boardId);
    void Add(CanvasElement element);
    void Remove(CanvasElement element);
    Task SaveChangesAsync();
}
