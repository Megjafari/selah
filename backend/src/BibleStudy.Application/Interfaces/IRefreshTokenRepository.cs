using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.Interfaces;

public interface IRefreshTokenRepository : IGenericRepository<RefreshToken>
{
    Task<RefreshToken?> GetByTokenAsync(string token);

    // Signs the user out everywhere.
    Task RevokeAllForUserAsync(int userId);
}