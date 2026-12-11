using BibleStudy.Application.Interfaces;
using BibleStudy.Domain.Entities;
using BibleStudy.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace BibleStudy.Infrastructure.Repositories;

public class ApiKeyRepository : GenericRepository<ApiKey>, IApiKeyRepository
{
    public ApiKeyRepository(AppDbContext context) : base(context)
    {
    }

    public Task<ApiKey?> GetByHashAsync(string keyHash)
        => Context.ApiKeys.AsNoTracking().FirstOrDefaultAsync(k => k.KeyHash == keyHash);

    public async Task<IReadOnlyList<ApiKey>> GetByUserAsync(int userId)
        => await Context.ApiKeys.Where(k => k.UserId == userId).OrderBy(k => k.CreatedAt).ToListAsync();

    public Task MarkUsedAsync(int id, DateTime when)
        => Context.ApiKeys.Where(k => k.Id == id).ExecuteUpdateAsync(k => k.SetProperty(x => x.LastUsedAt, when));

    public Task DeleteAllForUserAsync(int userId)
        => Context.ApiKeys.Where(k => k.UserId == userId).ExecuteDeleteAsync();
}
