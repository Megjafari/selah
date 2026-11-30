using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BibleStudy.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/[controller]")]
public class NotesController : ControllerBase
{
    private readonly INoteService _noteService;

    public NotesController(INoteService noteService)
    {
        _noteService = noteService;
    }

    // All filters are optional and combine: ?workspace=bible, ?book=JHN&chapter=3,
    // ?boardId=4, ?libraryBookId=5, ?kind=quote, ?q=grace. Newest first.
    [HttpGet]
    public async Task<ActionResult<IEnumerable<NoteDto>>> GetAll(
        [FromQuery] Workspace? workspace,
        [FromQuery] string? book,
        [FromQuery] int? chapter,
        [FromQuery] int? boardId,
        [FromQuery] NoteKind? kind,
        [FromQuery] string? q,
        [FromQuery] int? libraryBookId)
    {
        try
        {
            return Ok(await _noteService.QueryAsync(new NoteQuery(workspace, book, chapter, boardId, kind, q, libraryBookId)));
        }
        catch (ArgumentException ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<NoteDto>> GetById(int id)
    {
        try
        {
            return Ok(await _noteService.GetByIdAsync(id));
        }
        catch (NotFoundException ex)
        {
            return NotFound(ex.Message);
        }
    }

    [HttpPost]
    public async Task<ActionResult<NoteDto>> Create(CreateNoteDto dto)
    {
        try
        {
            var created = await _noteService.CreateAsync(dto);
            return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpPut("{id}")]
    public async Task<IActionResult> Update(int id, UpdateNoteDto dto)
    {
        try
        {
            await _noteService.UpdateAsync(id, dto);
            return NoContent();
        }
        catch (NotFoundException ex)
        {
            return NotFound(ex.Message);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(int id)
    {
        try
        {
            await _noteService.DeleteAsync(id);
            return NoContent();
        }
        catch (NotFoundException ex)
        {
            return NotFound(ex.Message);
        }
    }
}
