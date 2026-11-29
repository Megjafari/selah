using BibleStudy.Application.DTOs;
using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.Interfaces;

public interface ILibraryService
{
    Task<IReadOnlyList<BookSearchResultDto>> SearchAsync(string query);
    Task<IEnumerable<LibraryBookDto>> GetAllAsync(ReadingStatus? status);
    Task<LibraryBookDto> GetByIdAsync(int id);
    Task<LibraryBookDto> CreateAsync(CreateLibraryBookDto dto);
    Task UpdateAsync(int id, UpdateLibraryBookDto dto);
    Task DeleteAsync(int id);
    Task<BoardDto> GetBookBoardAsync(int id);
}
