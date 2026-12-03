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

    // Other books by an author, one edition each and without the given title,
    // in the language that title is listed in.
    Task<IReadOnlyList<BookSearchResultDto>> ByAuthorAsync(string author, string title);

    // Books on the same narrow subjects as a Google Books volume ("Fiction /
    // Fantasy / Epic"), in its language, without the given title. Empty when
    // the volume has no such subjects or the source has no volumes.
    Task<IReadOnlyList<BookSearchResultDto>> SameThemeAsync(string googleBooksId, string title);
}
