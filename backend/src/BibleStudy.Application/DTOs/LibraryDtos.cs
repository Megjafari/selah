using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.DTOs;

// One hit from a book search. From Google Books, Key is the volume id and
// GoogleBooksId is set; from Open Library, Key is the work id (OL45883W) and
// the cover is https://covers.openlibrary.org/b/id/{CoverId}-M.jpg.
public record BookSearchResultDto(
    string Key,
    string Title,
    IReadOnlyList<string> Authors,
    int? FirstPublishYear,
    int? CoverId,
    int? PageCount,
    string? GoogleBooksId = null,
    string? CoverUrl = null,
    string? Publisher = null,
    string? Description = null,
    IReadOnlyList<string>? Categories = null);

public record LibraryBookDto(
    int Id,
    string? OpenLibraryKey,
    string? GoogleBooksId,
    string Title,
    string? Authors,
    int? CoverId,
    string? CoverUrl,
    string? Publisher,
    string? Description,
    string? Categories,
    int? FirstPublishYear,
    int? PageCount,
    ReadingStatus Status,
    decimal? Rating,
    int NoteCount,
    DateTime CreatedAt,
    DateTime? UpdatedAt,
    DateTime? FinishedAt,
    int? ShelfPosition = null);

// Usually filled from a search result. The ids are optional so books that
// cannot be found can be added by hand. Status defaults to WantToRead.
public record CreateLibraryBookDto(
    string Title,
    string? Authors = null,
    string? OpenLibraryKey = null,
    int? CoverId = null,
    int? FirstPublishYear = null,
    int? PageCount = null,
    ReadingStatus? Status = null,
    decimal? Rating = null,
    string? GoogleBooksId = null,
    string? CoverUrl = null,
    string? Publisher = null,
    string? Description = null,
    string? Categories = null);

// What a search provider knows about a book beyond its title.
public record BookDetails(string? Description, string? Publisher, string? Categories, string? CoverUrl);

// Discover: categories to pick from, and the ones the user picked.
public record DiscoverCategoryDto(string Id, string Label, string Group);

public record DiscoverCategoriesDto(IReadOnlyList<DiscoverCategoryDto> All, IReadOnlyList<string> Chosen);

public record SetDiscoverCategoriesDto(IReadOnlyList<string> Ids);

// "View all" for one Discover category: a page at a time.
// Publisher narrows the search itself; Newest sorts by publication date.
public record BrowseQuery(int Page = 0, string? Publisher = null, bool Newest = false);

public record DiscoverPageDto(IReadOnlyList<BookSearchResultDto> Books, bool HasMore);

// The order of the books on one shelf of the overview, first to last.
public record ShelfOrderDto(ReadingStatus Status, IReadOnlyList<int> BookIds);

// Titles are normalized with LibraryService.NormalizeTitle.
public record OwnedBookKeys(
    IReadOnlySet<string> GoogleBooksIds, IReadOnlySet<string> OpenLibraryKeys, IReadOnlySet<string> Titles);

// Replaces the editable fields as sent; send Rating null to clear it.
public record UpdateLibraryBookDto(
    string Title,
    string? Authors,
    ReadingStatus Status,
    decimal? Rating);

// About an author, from Wikipedia: a one-line description ("British writer
// and lay theologian"), the article's first paragraph (Bio), a short
// biography (the article's introduction, a few paragraphs) when it says
// more, and a photo if there is one.
// SourceUrl is the article, credited under the text (CC BY-SA).
public record AuthorInfoDto(
    string Name, string? Description, string Bio, string? PhotoUrl, string SourceUrl,
    string? Biography = null);
