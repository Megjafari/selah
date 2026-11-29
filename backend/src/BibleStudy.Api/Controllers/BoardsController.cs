using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BibleStudy.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/[controller]")]
public class BoardsController : ControllerBase
{
    private readonly IBoardService _boardService;

    public BoardsController(IBoardService boardService)
    {
        _boardService = boardService;
    }

    // ?name= looks a board up by name (case-insensitive) and returns a list
    // with zero or one board. Notes on a board: GET /api/notes?boardId={id}.
    [HttpGet]
    public async Task<ActionResult<IEnumerable<BoardDto>>> GetAll([FromQuery] string? name)
    {
        if (name is null)
            return Ok(await _boardService.GetAllAsync());

        var board = await _boardService.FindByNameAsync(name);
        return Ok(board is null ? Array.Empty<BoardDto>() : new[] { board });
    }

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
