using BibleStudy.Application.DTOs;
using BibleStudy.Application.Interfaces;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;

namespace BibleStudy.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/[controller]")]
public class ReadingProgressController : ControllerBase
{
    private readonly IReadingProgressService _service;

    public ReadingProgressController(IReadingProgressService service)
    {
        _service = service;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<ChapterProgressDto>>> GetProgress()
    {
        var progress = await _service.GetProgressAsync();
        return Ok(progress);
    }

    [HttpPost("toggle")]
    public async Task<ActionResult<bool>> Toggle(ToggleChapterDto dto)
    {
        var isRead = await _service.ToggleChapterAsync(dto);
        return Ok(new { isRead });
    }

    [HttpGet("stats")]
    public async Task<ActionResult<ReadingStatsDto>> GetStats()
    {
        var stats = await _service.GetStatsAsync();
        return Ok(stats);
    }

    [HttpGet("activity")]
    public async Task<ActionResult<IEnumerable<ReadingActivityDto>>> GetActivity()
    {
        var activity = await _service.GetActivityAsync();
        return Ok(activity);
    }

    [HttpPost("mark-book")]
    public async Task<IActionResult> MarkBook(MarkBookReadDto dto)
    {
        await _service.MarkBookReadAsync(dto);
        return NoContent();
    }

    [HttpPost("mark-already-read")]
    public async Task<IActionResult> MarkAlreadyRead(MarkBookReadDto dto)
    {
        await _service.MarkAlreadyReadAsync(dto);
        return NoContent();
    }

    [HttpGet("full-stats")]
    public async Task<ActionResult<FullStatsDto>> GetFullStats()
    {
        var stats = await _service.GetFullStatsAsync();
        return Ok(stats);
    }

    [HttpPost("unmark")]
    public async Task<IActionResult> Unmark(ToggleChapterDto dto)
    {
        await _service.UnmarkChapterAsync(dto);
        return NoContent();
    }
}