using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.Interfaces;

public interface IUserRepository : IGenericRepository<User>
{
    Task<User?> GetByUsernameAsync(string username);
    Task<bool> ExistsByEmailAsync(string email);
    Task<bool> ExistsByUsernameAsync(string username);

    // Case-insensitive.
    Task<User?> GetByEmailAsync(string email);
    Task<User?> GetByGoogleSubjectAsync(string subject);
}