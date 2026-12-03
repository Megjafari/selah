using BibleStudy.Application.DTOs;
using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.Interfaces;

public interface ILibraryBookRepository : IGenericRepository<LibraryBook>
{
    Task<IEnumerable<LibraryBookDto>> GetAllByUserAsync(int userId, ReadingStatus? status);
    Task<LibraryBookDto?> GetDtoAsync(int id);
    Task<bool> OpenLibraryKeyExistsAsync(int userId, string openLibraryKey);
    Task<bool> GoogleBooksIdExistsAsync(int userId, string googleBooksId);

    // What the user already has, to leave out of Discover.
    Task<OwnedBookKeys> GetOwnedKeysAsync(int userId);

    // The user's books on one shelf (tracked, to be changed and saved).
    Task<List<LibraryBook>> GetOnShelfAsync(int userId, ReadingStatus status);

    // Saves changes to tracked books.
    Task SaveAsync();

    // Removes the book and its canvas; its notes stay as standalone Library notes.
    Task DeleteWithCanvasAsync(LibraryBook book);
}
