using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace BibleStudy.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/[controller]")]
public class BoardsController : ControllerBase
{
    private readonly IBoardService _boardService;
    private readonly ICanvasService _canvas;

    public BoardsController(IBoardService boardService, ICanvasService canvas)
    {
        _boardService = boardService;
        _canvas = canvas;
    }

    // Filters: ?workspace=bible|library|shared and ?kind=board|book.
    // ?name= looks up one of the user's own boards by name (case-insensitive,
    // within ?workspace when given) and returns a list with zero or one board.
    // Notes on a board: GET /api/notes?boardId={id}.
    [HttpGet]
    public async Task<ActionResult<IEnumerable<BoardDto>>> GetAll(
        [FromQuery] string? name, [FromQuery] Workspace? workspace, [FromQuery] BoardKind? kind)
    {
        if (name is null)
            return Ok(await _boardService.GetAllAsync(new BoardQuery(workspace, kind)));

        var board = await _boardService.FindByNameAsync(name, workspace);
        return Ok(board is null ? Array.Empty<BoardDto>() : new[] { board });
    }

    // The canvas for one book of the Bible (USFM id, e.g. ROM); created on first visit.
    [HttpGet("bible/{book}")]
    public Task<ActionResult<BoardDto>> GetBibleBookBoard(string book)
        => Handle<BoardDto>(async () => Ok(await _boardService.GetBibleBookBoardAsync(book)));

    [HttpGet("{id}")]
    public Task<ActionResult<BoardDto>> GetById(int id)
        => Handle<BoardDto>(async () => Ok(await _boardService.GetByIdAsync(id)));

    [HttpPost]
    public Task<ActionResult<BoardDto>> Create(CreateBoardDto dto)
        => Handle<BoardDto>(async () =>
        {
            var created = await _boardService.CreateAsync(dto);
            return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
        });

    [HttpPut("{id}")]
    public Task<ActionResult<BoardDto>> Update(int id, UpdateBoardDto dto)
        => Handle<BoardDto>(async () =>
        {
            await _boardService.UpdateAsync(id, dto);
            return NoContent();
        });

    // Deletes the board only; its notes are kept.
    [HttpDelete("{id}")]
    public Task<ActionResult<BoardDto>> Delete(int id)
        => Handle<BoardDto>(async () =>
        {
            await _boardService.DeleteAsync(id);
            return NoContent();
        });

    [HttpPost("{id}/notes/{noteId}")]
    public Task<ActionResult<BoardDto>> AddNote(int id, int noteId)
        => Handle<BoardDto>(async () =>
        {
            await _boardService.AddNoteAsync(id, noteId);
            return NoContent();
        });

    [HttpDelete("{id}/notes/{noteId}")]
    public Task<ActionResult<BoardDto>> RemoveNote(int id, int noteId)
        => Handle<BoardDto>(async () =>
        {
            await _boardService.RemoveNoteAsync(id, noteId);
            return NoContent();
        });

    // Canvas card positions. Notes on the board without a position are not listed.
    [HttpGet("{id}/layout")]
    public Task<ActionResult<IEnumerable<BoardNotePositionDto>>> GetLayout(int id)
        => Handle<IEnumerable<BoardNotePositionDto>>(async () => Ok(await _boardService.GetLayoutAsync(id)));

    // Saves positions for some or all notes on the board (others keep theirs).
    [HttpPut("{id}/layout")]
    public Task<ActionResult<BoardDto>> UpdateLayout(int id, UpdateBoardLayoutDto dto)
        => Handle<BoardDto>(async () =>
        {
            await _boardService.UpdateLayoutAsync(id, dto);
            return NoContent();
        });

    // Shapes and text drawn on the canvas, bottom to top.
    [HttpGet("{id}/elements")]
    public Task<ActionResult<IReadOnlyList<CanvasElementDto>>> GetElements(int id)
        => Handle<IReadOnlyList<CanvasElementDto>>(async () => Ok(await _canvas.GetElementsAsync(id)));

    // Creates or replaces the given elements and deletes the given ids.
    [HttpPut("{id}/elements")]
    public Task<ActionResult<BoardDto>> SaveElements(int id, SaveCanvasElementsDto dto)
        => Handle<BoardDto>(async () =>
        {
            await _canvas.SaveElementsAsync(id, dto);
            return NoContent();
        });

    // Draws a graph (nodes and the edges between them) as boxes and fastened
    // arrows, laid out by the server, next to what is already there.
    [HttpPost("{id}/graph")]
    [EnableRateLimiting("canvas-graph")]
    public Task<ActionResult<IReadOnlyList<CanvasElementDto>>> DrawGraph(int id, DrawGraphDto dto)
        => Handle<IReadOnlyList<CanvasElementDto>>(async () => Ok(await _canvas.DrawGraphAsync(id, dto)));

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
