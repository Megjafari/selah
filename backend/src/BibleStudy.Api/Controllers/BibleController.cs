using BibleStudy.Application.DTOs;
using BibleStudy.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace BibleStudy.Api.Controllers;

// Requires a signed-in user: every request spends the shared API.Bible quota.
[Authorize]
[EnableRateLimiting("bible")]
[ApiController]
[Route("api/[controller]")]
public class BibleController : ControllerBase
{
    private const string UpstreamError = "The Bible text service is unavailable. Please try again later.";

    private readonly IBibleTextProvider _bibleTextProvider;
    private readonly ILogger<BibleController> _logger;

    public BibleController(IBibleTextProvider bibleTextProvider, ILogger<BibleController> logger)
    {
        _bibleTextProvider = bibleTextProvider;
        _logger = logger;
    }

    [HttpGet("books")]
    public Task<ActionResult<IEnumerable<BibleBookDto>>> GetBooks(
        [FromQuery] string translation = "kjv")
        => Fetch(() => _bibleTextProvider.GetBooksAsync(translation));

    [HttpGet("books/{book}/chapters")]
    public Task<ActionResult<IEnumerable<int>>> GetChapters(
        string book, [FromQuery] string translation = "kjv")
        => Fetch(() => _bibleTextProvider.GetChaptersAsync(book, translation));

    [HttpGet("{book}/{chapter}")]
    public Task<ActionResult<BibleChapterDto>> GetChapter(
        string book, int chapter, [FromQuery] string translation = "kjv")
        => Fetch(() => _bibleTextProvider.GetChapterAsync(book, chapter, translation));

    private async Task<ActionResult<T>> Fetch<T>(Func<Task<T>> fetch)
    {
        try
        {
            return Ok(await fetch());
        }
        catch (ArgumentException ex)
        {
            return BadRequest(ex.Message);
        }
        catch (HttpRequestException ex)
        {
            // Log the upstream detail for us; never send it to the client.
            _logger.LogError(ex, "API.Bible request failed");
            return StatusCode(StatusCodes.Status502BadGateway, UpstreamError);
        }
    }
}
