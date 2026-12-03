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
    Task ReorderShelfAsync(ShelfOrderDto dto);
    Task DeleteAsync(int id);
    Task<BoardDto> GetBookBoardAsync(int id);
    Task<LibraryBookDto> LoadDetailsAsync(int id);
    Task<DiscoverCategoriesDto> GetDiscoverCategoriesAsync();
    Task<DiscoverCategoriesDto> SetDiscoverCategoriesAsync(SetDiscoverCategoriesDto dto);
    Task<IReadOnlyList<BookSearchResultDto>> DiscoverAsync(string categoryId);
    Task<IReadOnlyList<BookSearchResultDto>> SimilarAsync(int id);
    Task<DiscoverPageDto> DiscoverAllAsync(
        string categoryId, int page, string? publisher, int? fromYear, int? toYear, bool newest);
}
