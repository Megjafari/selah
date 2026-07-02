using BibleStudy.Application.Interfaces;
using BibleStudy.Domain.Entities;
using BibleStudy.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace BibleStudy.Infrastructure.Repositories;

public class ReadingActivityRepository : GenericRepository<ReadingActivity>, IReadingActivityRepository
{
    public ReadingActivityRepository(AppDbContext context) : base(context)
    {
    }

    public async Task<IEnumerable<ReadingActivity>> GetAllByUserAsync(int userId)
        => await Context.ReadingActivities
            .Where(ra => ra.UserId == userId)
            .OrderBy(ra => ra.Date)
            .ToListAsync();

    public async Task<ReadingActivity?> GetByDateAsync(int userId, DateOnly date)
        => await Context.ReadingActivities
            .FirstOrDefaultAsync(ra => ra.UserId == userId && ra.Date == date);
}