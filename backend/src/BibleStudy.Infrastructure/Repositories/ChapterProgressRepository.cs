using BibleStudy.Application.Interfaces;
using BibleStudy.Domain.Entities;
using BibleStudy.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace BibleStudy.Infrastructure.Repositories;

public class ChapterProgressRepository : GenericRepository<ChapterProgress>, IChapterProgressRepository
{
    public ChapterProgressRepository(AppDbContext context) : base(context)
    {
    }

    public async Task<IEnumerable<ChapterProgress>> GetAllByUserAsync(int userId)
        => await Context.ChapterProgress
            .Where(cp => cp.UserId == userId)
            .ToListAsync();

    public async Task<ChapterProgress?> GetByChapterAsync(int userId, string book, int chapter)
        => await Context.ChapterProgress
            .FirstOrDefaultAsync(cp => cp.UserId == userId && cp.Book == book && cp.Chapter == chapter);

    public async Task DeleteAllByUserAsync(int userId)
    {
        var rows = await Context.ChapterProgress
            .Where(cp => cp.UserId == userId)
            .ToListAsync();
        Context.ChapterProgress.RemoveRange(rows);
        await Context.SaveChangesAsync();
    }
}