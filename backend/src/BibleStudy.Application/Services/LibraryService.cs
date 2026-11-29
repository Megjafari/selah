using System.Text.RegularExpressions;
using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.Services;

public partial class LibraryService : ILibraryService
{
    public const int MaxTitleLength = 300;
    public const int MaxAuthorsLength = 300;
    public const int MaxQueryLength = 200;
    public const int MaxPageCount = 100_000;

    private readonly ILibraryBookRepository _repository;
    private readonly IBoardRepository _boards;
    private readonly IBookSearchProvider _search;
    private readonly ICurrentUser _currentUser;

    public LibraryService(
        ILibraryBookRepository repository, IBoardRepository boards,
        IBookSearchProvider search, ICurrentUser currentUser)
    {
        _repository = repository;
        _boards = boards;
        _search = search;
        _currentUser = currentUser;
    }

    public Task<IReadOnlyList<BookSearchResultDto>> SearchAsync(string query)
    {
        var trimmed = query?.Trim();
        if (string.IsNullOrEmpty(trimmed) || trimmed.Length < 2)
            throw new ArgumentException("Search for at least 2 characters.");
        if (trimmed.Length > MaxQueryLength)
            throw new ArgumentException($"Search text can be at most {MaxQueryLength} characters.");

        return _search.SearchAsync(trimmed);
    }

    public Task<IEnumerable<LibraryBookDto>> GetAllAsync(ReadingStatus? status)
        => _repository.GetAllByUserAsync(_currentUser.UserId, status);

    public async Task<LibraryBookDto> GetByIdAsync(int id)
    {
        await GetOwnedBookAsync(id);
        return (await _repository.GetDtoAsync(id))!;
    }

    public async Task<LibraryBookDto> CreateAsync(CreateLibraryBookDto dto)
    {
        var title = ValidateTitle(dto.Title);
        var authors = NormalizeAuthors(dto.Authors);
        ValidateRating(dto.Rating);

        var key = dto.OpenLibraryKey?.Trim();
        if (string.IsNullOrEmpty(key))
            key = null;
        else if (!IsValidOpenLibraryKey(key))
            throw new ArgumentException("OpenLibraryKey must be an Open Library work id such as OL45883W.");

        if (dto.CoverId is <= 0)
            throw new ArgumentException("CoverId must be positive.");
        if (dto.FirstPublishYear is not null && (dto.FirstPublishYear < -5000 || dto.FirstPublishYear > DateTime.UtcNow.Year + 5))
            throw new ArgumentException("FirstPublishYear is out of range.");
        if (dto.PageCount is not null && (dto.PageCount < 1 || dto.PageCount > MaxPageCount))
            throw new ArgumentException($"PageCount must be between 1 and {MaxPageCount}.");

        if (key is not null && await _repository.OpenLibraryKeyExistsAsync(_currentUser.UserId, key))
            throw new ConflictException("This book is already in your library.");

        var now = DateTime.UtcNow;
        var status = dto.Status ?? ReadingStatus.WantToRead;
        var book = new LibraryBook
        {
            OpenLibraryKey = key,
            Title = title,
            Authors = authors,
            CoverId = dto.CoverId,
            FirstPublishYear = dto.FirstPublishYear,
            PageCount = dto.PageCount,
            Status = status,
            Rating = dto.Rating,
            FinishedAt = status == ReadingStatus.Finished ? now : null,
            CreatedAt = now,
            UserId = _currentUser.UserId
        };

        var created = await _repository.AddAsync(book);
        return ToDto(created, noteCount: 0);
    }

    public async Task UpdateAsync(int id, UpdateLibraryBookDto dto)
    {
        var title = ValidateTitle(dto.Title);
        var authors = NormalizeAuthors(dto.Authors);
        ValidateRating(dto.Rating);
        if (!Enum.IsDefined(dto.Status))
            throw new ArgumentException("Unknown status.");

        var book = await GetOwnedBookAsync(id);
        var now = DateTime.UtcNow;

        if (dto.Status == ReadingStatus.Finished && book.Status != ReadingStatus.Finished)
            book.FinishedAt = now;
        else if (dto.Status != ReadingStatus.Finished)
            book.FinishedAt = null;

        var renamed = book.Title != title;
        book.Title = title;
        book.Authors = authors;
        book.Status = dto.Status;
        book.Rating = dto.Rating;
        book.UpdatedAt = now;
        await _repository.UpdateAsync(book);

        // The book's canvas carries its title.
        if (renamed && await _boards.GetLibraryBookBoardAsync(book.Id) is { } board)
        {
            board.Name = title;
            board.NormalizedName = Board.Normalize(title);
            await _boards.UpdateAsync(board);
        }
    }

    public async Task DeleteAsync(int id)
    {
        var book = await GetOwnedBookAsync(id);
        await _repository.DeleteWithCanvasAsync(book);
    }

    // The canvas for one library book, created on first visit.
    public async Task<BoardDto> GetBookBoardAsync(int id)
    {
        var book = await GetOwnedBookAsync(id);
        var board = await BookBoards.GetOrCreateLibraryBoardAsync(_boards, book);
        return (await _boards.GetDtoAsync(board.Id))!;
    }

    private async Task<LibraryBook> GetOwnedBookAsync(int id)
    {
        var book = await _repository.GetByIdAsync(id);
        if (book is null || book.UserId != _currentUser.UserId)
            throw new NotFoundException($"Book with id {id} was not found.");
        return book;
    }

    public static bool IsValidOpenLibraryKey(string key) => OpenLibraryKeyPattern().IsMatch(key);

    [GeneratedRegex("^OL[0-9]{1,10}W$")]
    private static partial Regex OpenLibraryKeyPattern();

    private static string ValidateTitle(string? title)
    {
        var trimmed = title?.Trim();
        if (string.IsNullOrEmpty(trimmed))
            throw new ArgumentException("Title is required.");
        if (trimmed.Length > MaxTitleLength)
            throw new ArgumentException($"Title can be at most {MaxTitleLength} characters.");
        return trimmed;
    }

    private static string? NormalizeAuthors(string? authors)
    {
        var trimmed = authors?.Trim();
        if (string.IsNullOrEmpty(trimmed))
            return null;
        if (trimmed.Length > MaxAuthorsLength)
            throw new ArgumentException($"Authors can be at most {MaxAuthorsLength} characters.");
        return trimmed;
    }

    private static void ValidateRating(int? rating)
    {
        if (rating is not null && (rating < 1 || rating > 5))
            throw new ArgumentException("Rating must be between 1 and 5.");
    }

    private static LibraryBookDto ToDto(LibraryBook b, int noteCount)
        => new(b.Id, b.OpenLibraryKey, b.Title, b.Authors, b.CoverId, b.FirstPublishYear, b.PageCount,
               b.Status, b.Rating, noteCount, b.CreatedAt, b.UpdatedAt, b.FinishedAt);
}
