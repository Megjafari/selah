using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.DTOs;

// One hit from an Open Library search. Key is the work id (OL45883W);
// the cover image is https://covers.openlibrary.org/b/id/{CoverId}-M.jpg.
public record BookSearchResultDto(
    string Key,
    string Title,
    IReadOnlyList<string> Authors,
    int? FirstPublishYear,
    int? CoverId,
    int? PageCount);

public record LibraryBookDto(
    int Id,
    string? OpenLibraryKey,
    string Title,
    string? Authors,
    int? CoverId,
    int? FirstPublishYear,
    int? PageCount,
    ReadingStatus Status,
    int? Rating,
    int NoteCount,
    DateTime CreatedAt,
    DateTime? UpdatedAt,
    DateTime? FinishedAt);

// Usually filled from a search result. OpenLibraryKey is optional so books
// missing from Open Library can be added by hand. Status defaults to WantToRead.
public record CreateLibraryBookDto(
    string Title,
    string? Authors = null,
    string? OpenLibraryKey = null,
    int? CoverId = null,
    int? FirstPublishYear = null,
    int? PageCount = null,
    ReadingStatus? Status = null,
    int? Rating = null);

// Replaces the editable fields as sent; send Rating null to clear it.
public record UpdateLibraryBookDto(
    string Title,
    string? Authors,
    ReadingStatus Status,
    int? Rating);
