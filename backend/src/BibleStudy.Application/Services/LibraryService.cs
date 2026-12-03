using System.Globalization;
using System.Text;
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
    public const int MaxPublisherLength = 200;
    public const int MaxCategoriesLength = 300;
    public const int MaxDescriptionLength = 4000;
    public const int MaxCoverUrlLength = 500;
    public const int MaxDiscoverCategories = 12;

    // How long to wait before looking up a missing description again.
    private static readonly TimeSpan DetailsRetry = TimeSpan.FromDays(7);

    private readonly ILibraryBookRepository _repository;
    private readonly IBoardRepository _boards;
    private readonly IBookSearchProvider _search;
    private readonly IUserRepository _users;
    private readonly ICurrentUser _currentUser;

    public LibraryService(
        ILibraryBookRepository repository, IBoardRepository boards,
        IBookSearchProvider search, IUserRepository users, ICurrentUser currentUser)
    {
        _repository = repository;
        _boards = boards;
        _search = search;
        _users = users;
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

        var googleId = dto.GoogleBooksId?.Trim();
        if (string.IsNullOrEmpty(googleId))
            googleId = null;
        else if (!IsValidGoogleBooksId(googleId))
            throw new ArgumentException("GoogleBooksId must be a Google Books volume id.");

        var coverUrl = dto.CoverUrl?.Trim();
        if (string.IsNullOrEmpty(coverUrl))
            coverUrl = null;
        else if (!IsValidCoverUrl(coverUrl))
            throw new ArgumentException("CoverUrl must be a Google Books image.");

        var publisher = Optional(dto.Publisher, MaxPublisherLength, "Publisher");
        var description = Optional(dto.Description, MaxDescriptionLength, "Description");
        var categories = Optional(dto.Categories, MaxCategoriesLength, "Categories");

        if (dto.CoverId is <= 0)
            throw new ArgumentException("CoverId must be positive.");
        if (dto.FirstPublishYear is not null && (dto.FirstPublishYear < -5000 || dto.FirstPublishYear > DateTime.UtcNow.Year + 5))
            throw new ArgumentException("FirstPublishYear is out of range.");
        if (dto.PageCount is not null && (dto.PageCount < 1 || dto.PageCount > MaxPageCount))
            throw new ArgumentException($"PageCount must be between 1 and {MaxPageCount}.");

        if (key is not null && await _repository.OpenLibraryKeyExistsAsync(_currentUser.UserId, key))
            throw new ConflictException("This book is already in your library.");
        if (googleId is not null && await _repository.GoogleBooksIdExistsAsync(_currentUser.UserId, googleId))
            throw new ConflictException("This book is already in your library.");

        var now = DateTime.UtcNow;
        var status = dto.Status ?? ReadingStatus.WantToRead;
        var book = new LibraryBook
        {
            OpenLibraryKey = key,
            GoogleBooksId = googleId,
            Title = title,
            Authors = authors,
            CoverId = dto.CoverId,
            CoverUrl = coverUrl,
            Publisher = publisher,
            Description = description,
            Categories = categories,
            // Saved from a search result: no need to look the details up later.
            DetailsCheckedAt = googleId is not null ? now : null,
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
        // On another shelf the book takes the default place there.
        if (book.Status != dto.Status)
            book.ShelfPosition = null;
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

    // A book saved without a description (older books, or from Open Library):
    // look it up once, then at most once a week if nothing was found.
    public async Task<LibraryBookDto> LoadDetailsAsync(int id)
    {
        var book = await GetOwnedBookAsync(id);
        var now = DateTime.UtcNow;
        if (book.Description is null && (book.DetailsCheckedAt is null || now - book.DetailsCheckedAt > DetailsRetry))
        {
            var details = await _search.FindDetailsAsync(book.Title, book.Authors);
            if (details is not null)
            {
                book.Description ??= Cut(details.Description, MaxDescriptionLength);
                book.Publisher ??= Cut(details.Publisher, MaxPublisherLength);
                book.Categories ??= Cut(details.Categories, MaxCategoriesLength);
                if (book.CoverId is null && book.CoverUrl is null
                    && details.CoverUrl is { } url && IsValidCoverUrl(url))
                    book.CoverUrl = url;
            }
            book.DetailsCheckedAt = now;
            await _repository.UpdateAsync(book);
        }
        return (await _repository.GetDtoAsync(id))!;
    }

    // ---- Discover ----

    public async Task<DiscoverCategoriesDto> GetDiscoverCategoriesAsync()
    {
        var user = await GetUserAsync();
        return new DiscoverCategoriesDto(
            DiscoverCategories.All.Select(c => new DiscoverCategoryDto(c.Id, c.Label, c.Group)).ToList(),
            user.DiscoverCategories.Where(id => DiscoverCategories.Find(id) is not null).ToList());
    }

    public async Task<DiscoverCategoriesDto> SetDiscoverCategoriesAsync(SetDiscoverCategoriesDto dto)
    {
        var ids = (dto.Ids ?? []).Select(i => i?.Trim() ?? "").Distinct().ToList();
        if (ids.Count > MaxDiscoverCategories)
            throw new ArgumentException($"Choose at most {MaxDiscoverCategories} categories.");
        if (ids.FirstOrDefault(i => DiscoverCategories.Find(i) is null) is { } unknown)
            throw new ArgumentException($"Unknown category: {unknown}.");

        var user = await GetUserAsync();
        user.DiscoverCategories = ids;
        await _users.UpdateAsync(user);
        return await GetDiscoverCategoriesAsync();
    }

    // Books in one category, without the ones already in the library.
    public async Task<IReadOnlyList<BookSearchResultDto>> DiscoverAsync(string categoryId)
    {
        var category = DiscoverCategories.Find(categoryId)
            ?? throw new NotFoundException($"Unknown category: {categoryId}.");
        return await WithoutOwnedAsync(await _search.BrowseAsync(category));
    }

    public const int SimilarLimit = 12;

    // Recommendations for one of the user's books: more by the same author,
    // taking turns with books on the book's own narrow subjects. Without
    // those, the Discover category it falls under (one the user follows, if
    // any), from a point that differs per book. Books already in the library
    // are left out.
    public async Task<IReadOnlyList<BookSearchResultDto>> SimilarAsync(int id)
    {
        var book = await GetOwnedBookAsync(id);
        var author = book.Authors?.Split(',')[0].Trim();
        IReadOnlyList<BookSearchResultDto> byAuthor = string.IsNullOrEmpty(author)
            ? []
            : await _search.ByAuthorAsync(author, book.Title);
        IReadOnlyList<BookSearchResultDto> onTopic = book.GoogleBooksId is { } googleId
            ? await _search.SameThemeAsync(googleId, book.Title)
            : [];
        if (onTopic.Count == 0 && await SimilarCategoryAsync(book.Categories) is { } category)
        {
            var all = await _search.BrowseAsync(category);
            var start = all.Count == 0 ? 0 : book.Id % all.Count;
            onTopic = all.Skip(start).Concat(all.Take(start)).ToList();
        }

        var owned = await _repository.GetOwnedKeysAsync(_currentUser.UserId);
        var ownedWorks = owned.Titles.Select(WorkKey).Append(WorkKey(book.Title)).ToHashSet();
        return Alternate(byAuthor, onTopic)
            .Where(b => !(b.GoogleBooksId is { } g && owned.GoogleBooksIds.Contains(g))
                && !owned.OpenLibraryKeys.Contains(b.Key)
                && !ownedWorks.Contains(WorkKey(b.Title)))
            .GroupBy(b => WorkKey(b.Title))
            .Select(g => g.First())
            .Take(SimilarLimit)
            .ToList();
    }

    // One key for every edition of a work: "Les Misérables: A Novel",
    // "LES MISERABLES PAR VICTOR HUGO" and "Miserables" are all "miserables";
    // "The Hobbit, Or, There and Back Again (Deluxe)" is "hobbit".
    public static string WorkKey(string title)
    {
        var text = EditionTail().Split(title.ToLowerInvariant())[0].Normalize(NormalizationForm.FormD);
        var plain = string.Concat(text.Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark));
        return string.Join(' ', NonWord().Split(plain).Where(w => w.Length > 0 && !Articles.Contains(w)));
    }

    private static readonly HashSet<string> Articles = ["the", "a", "an", "le", "la", "les"];

    private static IEnumerable<T> Alternate<T>(IReadOnlyList<T> first, IReadOnlyList<T> second)
    {
        for (var i = 0; i < Math.Max(first.Count, second.Count); i++)
        {
            if (i < first.Count)
                yield return first[i];
            if (i < second.Count)
                yield return second[i];
        }
    }

    private async Task<DiscoverCategory?> SimilarCategoryAsync(string? bookCategories)
    {
        var matches = DiscoverCategories.Matching(bookCategories);
        if (matches.Count == 0)
            return null;
        var user = await GetUserAsync();
        return user.DiscoverCategories.Select(DiscoverCategories.Find).FirstOrDefault(c => c is not null && matches.Contains(c))
            ?? matches[0];
    }

    private async Task<IReadOnlyList<BookSearchResultDto>> WithoutOwnedAsync(IReadOnlyList<BookSearchResultDto> books)
    {
        var owned = await _repository.GetOwnedKeysAsync(_currentUser.UserId);
        return books
            .Where(b => !(b.GoogleBooksId is { } g && owned.GoogleBooksIds.Contains(g))
                && !owned.OpenLibraryKeys.Contains(b.Key)
                && !owned.Titles.Contains(NormalizeTitle(b.Title)))
            .ToList();
    }

    // "View all": every book in a category, filtered and a page at a time.
    // Books already in the library stay in (the page marks them).
    public async Task<DiscoverPageDto> DiscoverAllAsync(
        string categoryId, int page, string? publisher, int? fromYear, int? toYear, bool newest)
    {
        var category = DiscoverCategories.Find(categoryId)
            ?? throw new NotFoundException($"Unknown category: {categoryId}.");
        if (page < 0 || page > 50)
            throw new ArgumentException("Page is out of range.");
        var pub = Optional(publisher, MaxPublisherLength, "Publisher");
        if (fromYear is < 0 or > 3000 || toYear is < 0 or > 3000)
            throw new ArgumentException("Year is out of range.");
        if (fromYear is not null && toYear is not null && fromYear > toYear)
            throw new ArgumentException("From year must be before to year.");

        var result = await _search.BrowseAllAsync(category, new BrowseQuery(page, pub, newest));
        if (fromYear is null && toYear is null)
            return result;

        // Google cannot filter by year; filter the page instead.
        var books = result.Books
            .Where(b => b.FirstPublishYear is { } y && (fromYear is null || y >= fromYear) && (toYear is null || y <= toYear))
            .ToList();
        return result with { Books = books };
    }

    public static string NormalizeTitle(string title)
        => title.Split(':')[0].Trim().ToLowerInvariant();

    private async Task<User> GetUserAsync()
        => await _users.GetByIdAsync(_currentUser.UserId)
            ?? throw new NotFoundException("User was not found.");

    private async Task<LibraryBook> GetOwnedBookAsync(int id)
    {
        var book = await _repository.GetByIdAsync(id);
        if (book is null || book.UserId != _currentUser.UserId)
            throw new NotFoundException($"Book with id {id} was not found.");
        return book;
    }

    // Where the work's name ends and the edition's begins.
    [GeneratedRegex(@":|\(|\[|,\s*or\b| by | par | - ")]
    private static partial Regex EditionTail();

    [GeneratedRegex(@"[^\p{L}\p{N}]+")]
    private static partial Regex NonWord();

    public static bool IsValidOpenLibraryKey(string key) => OpenLibraryKeyPattern().IsMatch(key);

    public static bool IsValidGoogleBooksId(string id) => GoogleBooksIdPattern().IsMatch(id);

    // Only Google's own image hosts, over https.
    public static bool IsValidCoverUrl(string url)
        => url.Length <= MaxCoverUrlLength
            && Uri.TryCreate(url, UriKind.Absolute, out var uri)
            && uri.Scheme == Uri.UriSchemeHttps
            && uri.Host is "books.google.com" or "books.googleusercontent.com";

    [GeneratedRegex("^[A-Za-z0-9_-]{6,20}$")]
    private static partial Regex GoogleBooksIdPattern();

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

    private static string? Optional(string? value, int max, string name)
    {
        var trimmed = value?.Trim();
        if (string.IsNullOrEmpty(trimmed))
            return null;
        if (trimmed.Length > max)
            throw new ArgumentException($"{name} can be at most {max} characters.");
        return trimmed;
    }

    private static string? Cut(string? value, int max)
        => string.IsNullOrWhiteSpace(value) ? null : value.Length > max ? value[..max] : value;

    // Half stars: 0.5, 1, 1.5 … 5.
    private static void ValidateRating(decimal? rating)
    {
        if (rating is not null && (rating < 0.5m || rating > 5 || rating * 2 % 1 != 0))
            throw new ArgumentException("Rating must be between 0.5 and 5, in half stars.");
    }

    public const int MaxShelfOrder = 2000;

    // Puts the books on a shelf in the order given. Ids of books that are not
    // (or no longer) on that shelf are skipped; books on the shelf left out
    // of the list go back to the default place.
    public async Task ReorderShelfAsync(ShelfOrderDto dto)
    {
        if (!Enum.IsDefined(dto.Status))
            throw new ArgumentException("Unknown status.");
        if (dto.BookIds is null || dto.BookIds.Count > MaxShelfOrder)
            throw new ArgumentException($"Send at most {MaxShelfOrder} books.");
        if (dto.BookIds.Distinct().Count() != dto.BookIds.Count)
            throw new ArgumentException("A book can be on the list only once.");

        var shelf = await _repository.GetOnShelfAsync(_currentUser.UserId, dto.Status);
        var position = dto.BookIds.Select((id, i) => (id, i)).ToDictionary(x => x.id, x => x.i);
        foreach (var book in shelf)
            book.ShelfPosition = position.TryGetValue(book.Id, out var at) ? at : null;
        await _repository.SaveAsync();
    }

    private static LibraryBookDto ToDto(LibraryBook b, int noteCount)
        => new(b.Id, b.OpenLibraryKey, b.GoogleBooksId, b.Title, b.Authors, b.CoverId, b.CoverUrl,
               b.Publisher, b.Description, b.Categories, b.FirstPublishYear, b.PageCount, b.Status, b.Rating, noteCount, b.CreatedAt, b.UpdatedAt, b.FinishedAt, b.ShelfPosition);
}
