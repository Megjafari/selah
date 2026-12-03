using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace BibleStudy.Api.Controllers;

// The user's library: books found through Google Books, each with a status,
// a rating, notes (GET /api/notes?libraryBookId={id}) and its own canvas.
[Authorize]
[ApiController]
[Route("api/[controller]")]
public class LibraryController : ControllerBase
{
    private readonly ILibraryService _library;
    private readonly IAuthorInfoProvider _authors;
    private readonly ICoverImageSource _covers;
    private readonly ILogger<LibraryController> _logger;

    public LibraryController(
        ILibraryService library, IAuthorInfoProvider authors, ICoverImageSource covers,
        ILogger<LibraryController> logger)
    {
        _library = library;
        _authors = authors;
        _covers = covers;
        _logger = logger;
    }

    // Searches books by title, author, publisher or ISBN.
    [HttpGet("search")]
    [EnableRateLimiting("library-search")]
    public async Task<ActionResult<IReadOnlyList<BookSearchResultDto>>> Search([FromQuery] string? q)
    {
        try
        {
            return Ok(await _library.SearchAsync(q ?? ""));
        }
        catch (ArgumentException ex)
        {
            return BadRequest(ex.Message);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            _logger.LogWarning(ex, "Book search failed");
            return StatusCode(StatusCodes.Status502BadGateway, "Book search is unavailable right now.");
        }
    }

    // Optional filter: ?status=wantToRead|reading|finished.
    [HttpGet("books")]
    public async Task<ActionResult<IEnumerable<LibraryBookDto>>> GetAll([FromQuery] ReadingStatus? status)
        => Ok(await _library.GetAllAsync(status));

    [HttpGet("books/{id}")]
    public Task<ActionResult<LibraryBookDto>> GetById(int id)
        => Handle<LibraryBookDto>(async () => Ok(await _library.GetByIdAsync(id)));

    [HttpPost("books")]
    public Task<ActionResult<LibraryBookDto>> Create(CreateLibraryBookDto dto)
        => Handle<LibraryBookDto>(async () =>
        {
            var created = await _library.CreateAsync(dto);
            return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
        });

    [HttpPut("books/{id}")]
    public Task<ActionResult<LibraryBookDto>> Update(int id, UpdateLibraryBookDto dto)
        => Handle<LibraryBookDto>(async () =>
        {
            await _library.UpdateAsync(id, dto);
            return NoContent();
        });

    // The order of the books on one shelf of the overview.
    [HttpPut("shelves/order")]
    public Task<ActionResult<LibraryBookDto>> ReorderShelf(ShelfOrderDto dto)
        => Handle<LibraryBookDto>(async () =>
        {
            await _library.ReorderShelfAsync(dto);
            return NoContent();
        });

    // Removes the book and its canvas. Its notes are kept as standalone Library notes.
    [HttpDelete("books/{id}")]
    public Task<ActionResult<LibraryBookDto>> Delete(int id)
        => Handle<LibraryBookDto>(async () =>
        {
            await _library.DeleteAsync(id);
            return NoContent();
        });

    // The book's canvas, created on first visit. Layout: /api/boards/{boardId}/layout.
    [HttpGet("books/{id}/board")]
    public Task<ActionResult<BoardDto>> GetBoard(int id)
        => Handle<BoardDto>(async () => Ok(await _library.GetBookBoardAsync(id)));

    // Fills in the description (and publisher, categories) for a book saved
    // without one. Cheap after the first call.
    [HttpPost("books/{id}/details")]
    [EnableRateLimiting("library-search")]
    public Task<ActionResult<LibraryBookDto>> LoadDetails(int id)
        => HandleLookup<LibraryBookDto>(async () => Ok(await _library.LoadDetailsAsync(id)));

    // Recommendations: more by the author and on the same subject.
    [HttpGet("books/{id}/similar")]
    [EnableRateLimiting("library-search")]
    public Task<ActionResult<IReadOnlyList<BookSearchResultDto>>> Similar(int id)
        => HandleLookup<IReadOnlyList<BookSearchResultDto>>(async () => Ok(await _library.SimilarAsync(id)));

    // Discover: the categories to choose from and the user's choice.
    [HttpGet("discover/categories")]
    public async Task<ActionResult<DiscoverCategoriesDto>> GetCategories()
        => Ok(await _library.GetDiscoverCategoriesAsync());

    [HttpPut("discover/categories")]
    public Task<ActionResult<DiscoverCategoriesDto>> SetCategories(SetDiscoverCategoriesDto dto)
        => Handle<DiscoverCategoriesDto>(async () => Ok(await _library.SetDiscoverCategoriesAsync(dto)));

    // Books in one category that are not in the library yet.
    [HttpGet("discover/{categoryId}")]
    [EnableRateLimiting("library-search")]
    public Task<ActionResult<IReadOnlyList<BookSearchResultDto>>> Discover(string categoryId)
        => HandleLookup<IReadOnlyList<BookSearchResultDto>>(async () => Ok(await _library.DiscoverAsync(categoryId)));

    // "View all": every book in a category, a page of up to 40 at a time.
    // Optional: ?publisher=Penguin&from=1900&to=2000&sort=newest.
    [HttpGet("discover/{categoryId}/all")]
    [EnableRateLimiting("library-search")]
    public Task<ActionResult<DiscoverPageDto>> DiscoverAll(
        string categoryId, [FromQuery] int page = 0, [FromQuery] string? publisher = null,
        [FromQuery] int? from = null, [FromQuery] int? to = null, [FromQuery] string? sort = null)
        => HandleLookup<DiscoverPageDto>(async () => Ok(await _library.DiscoverAllAsync(
            categoryId, page, publisher, from, to, string.Equals(sort, "newest", StringComparison.OrdinalIgnoreCase))));

    // A small copy of the book's cover, so the bookshelf can colour its spine.
    // 404 when the book has no cover.
    [HttpGet("books/{id}/cover-thumbnail")]
    [ResponseCache(Duration = 7 * 24 * 3600, Location = ResponseCacheLocation.Client)]
    public async Task<IActionResult> CoverThumbnail(int id)
    {
        LibraryBookDto book;
        try
        {
            book = await _library.GetByIdAsync(id);
        }
        catch (NotFoundException)
        {
            return NotFound();
        }
        try
        {
            var image = await _covers.GetThumbnailAsync(book.CoverUrl, book.CoverId);
            return image is null ? NotFound() : File(image.Bytes, image.ContentType);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            _logger.LogWarning(ex, "Cover thumbnail failed");
            return StatusCode(StatusCodes.Status502BadGateway);
        }
    }

    // About an author: ?name=C. S. Lewis. 404 when Wikipedia has no writer by that name.
    [HttpGet("authors")]
    [EnableRateLimiting("library-search")]
    public async Task<ActionResult<AuthorInfoDto>> Author([FromQuery] string? name)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Length > 120)
            return BadRequest("Give an author's name of at most 120 characters.");
        try
        {
            var author = await _authors.FindAsync(name);
            return author is null ? NotFound() : Ok(author);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or System.Text.Json.JsonException)
        {
            _logger.LogWarning(ex, "Author lookup failed");
            return StatusCode(StatusCodes.Status502BadGateway, "Author details are unavailable right now.");
        }
    }

    // Like Handle, and answers 502 when the book service is down.
    private async Task<ActionResult<T>> HandleLookup<T>(Func<Task<ActionResult<T>>> action)
    {
        try
        {
            return await Handle(action);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            _logger.LogWarning(ex, "Book lookup failed");
            return StatusCode(StatusCodes.Status502BadGateway, "Book search is unavailable right now.");
        }
    }

    private async Task<ActionResult<T>> Handle<T>(Func<Task<ActionResult<T>>> action)
    {
        try
        {
            return await action();
        }
        catch (NotFoundException ex)
        {
            return NotFound(ex.Message);
        }
        catch (ConflictException ex)
        {
            return Conflict(ex.Message);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(ex.Message);
        }
    }
}
