using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.Interfaces;

public interface IApiKeyRepository : IGenericRepository<ApiKey>
{
    Task<ApiKey?> GetByHashAsync(string keyHash);
    Task<IReadOnlyList<ApiKey>> GetByUserAsync(int userId);
}
