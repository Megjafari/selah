using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace BibleStudy.Api.Controllers;

// The user's library: books found through Open Library, each with a status,
// a rating, notes (GET /api/notes?libraryBookId={id}) and its own canvas.
[Authorize]
[ApiController]
[Route("api/[controller]")]
public class LibraryController : ControllerBase
{
    private readonly ILibraryService _library;
    private readonly ILogger<LibraryController> _logger;

    public LibraryController(ILibraryService library, ILogger<LibraryController> logger)
    {
        _library = library;
        _logger = logger;
    }

    // Searches Open Library by title, author or ISBN.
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
            _logger.LogWarning(ex, "Open Library search failed");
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
