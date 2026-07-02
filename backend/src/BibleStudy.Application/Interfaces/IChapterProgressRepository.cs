using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.Interfaces;

public interface IChapterProgressRepository : IGenericRepository<ChapterProgress>
{
    Task<IEnumerable<ChapterProgress>> GetAllByUserAsync(int userId);
    Task<ChapterProgress?> GetByChapterAsync(int userId, string book, int chapter);
    Task DeleteAllByUserAsync(int userId);
}