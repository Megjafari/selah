using BibleStudy.Application.DTOs;
using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.Interfaces;

public interface ILibraryBookRepository : IGenericRepository<LibraryBook>
{
    Task<IEnumerable<LibraryBookDto>> GetAllByUserAsync(int userId, ReadingStatus? status);
    Task<LibraryBookDto?> GetDtoAsync(int id);
    Task<bool> OpenLibraryKeyExistsAsync(int userId, string openLibraryKey);

    // Removes the book and its canvas; its notes stay as standalone Library notes.
    Task DeleteWithCanvasAsync(LibraryBook book);
}
