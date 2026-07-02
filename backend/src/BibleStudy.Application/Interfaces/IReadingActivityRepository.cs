using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.Interfaces;

public interface IReadingActivityRepository : IGenericRepository<ReadingActivity>
{
    Task<IEnumerable<ReadingActivity>> GetAllByUserAsync(int userId);
    Task<ReadingActivity?> GetByDateAsync(int userId, DateOnly date);
}