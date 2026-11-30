using BibleStudy.Application.Interfaces;
using BibleStudy.Domain.Entities;
using BibleStudy.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace BibleStudy.Infrastructure.Repositories;

public class CanvasElementRepository : ICanvasElementRepository
{
    private readonly AppDbContext _context;

    public CanvasElementRepository(AppDbContext context)
    {
        _context = context;
    }

    public async Task<IReadOnlyList<CanvasElement>> GetByBoardAsync(int boardId)
        => await _context.CanvasElements.AsNoTracking().Where(e => e.BoardId == boardId).ToListAsync();

    public async Task<IReadOnlyList<CanvasElement>> GetByIdsAsync(IReadOnlyCollection<Guid> ids)
        => await _context.CanvasElements.Where(e => ids.Contains(e.Id)).ToListAsync();

    public Task<int> CountAsync(int boardId)
        => _context.CanvasElements.CountAsync(e => e.BoardId == boardId);

    public void Add(CanvasElement element) => _context.CanvasElements.Add(element);

    public void Remove(CanvasElement element) => _context.CanvasElements.Remove(element);

    public Task SaveChangesAsync() => _context.SaveChangesAsync();
}
