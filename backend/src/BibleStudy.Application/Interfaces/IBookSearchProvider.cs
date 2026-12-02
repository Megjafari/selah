using BibleStudy.Application.DTOs;
using BibleStudy.Application.Services;

namespace BibleStudy.Application.Interfaces;

public interface IBookSearchProvider
{
    // Books matching a title, author, publisher or ISBN.
    Task<IReadOnlyList<BookSearchResultDto>> SearchAsync(string query);

    // Well-known books in a Discover category.
    Task<IReadOnlyList<BookSearchResultDto>> BrowseAsync(DiscoverCategory category);

    // Every book in a Discover category, a page at a time.
    Task<DiscoverPageDto> BrowseAllAsync(DiscoverCategory category, BrowseQuery query);

    // Description and more for a book saved without them, or null if unknown.
    Task<BookDetails?> FindDetailsAsync(string title, string? authors);
}
