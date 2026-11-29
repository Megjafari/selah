using BibleStudy.Application.DTOs;
using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.Interfaces;

public interface IBoardRepository : IGenericRepository<Board>
{
    Task<IEnumerable<BoardDto>> GetAllByUserAsync(int userId);
    Task<BoardDto?> GetDtoAsync(int id);
    Task<Board?> GetByNormalizedNameAsync(int userId, string normalizedName);
    Task<bool> NameExistsAsync(int userId, string normalizedName, int? excludeBoardId = null);

    // Returns the subset of boardIds that belong to the user.
    Task<IReadOnlyList<Board>> GetOwnedAsync(int userId, IEnumerable<int> boardIds);

    Task<bool> LinkExistsAsync(int boardId, int noteId);
    Task AddLinkAsync(BoardNote link);
    Task RemoveLinkAsync(int boardId, int noteId);

    // Tracked links of a board, for reading and updating canvas positions.
    Task<IReadOnlyList<BoardNote>> GetLinksAsync(int boardId);
    Task SaveChangesAsync();
}
