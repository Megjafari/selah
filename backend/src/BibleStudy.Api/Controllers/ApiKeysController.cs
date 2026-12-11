using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BibleStudy.Api.Controllers;

// The user's keys for AI tools. Only a signed-in user can see or change
// them; a key itself cannot (see ApiKeyAccess).
[Authorize]
[ApiController]
[Route("api/[controller]")]
public class ApiKeysController : ControllerBase
{
    private readonly IApiKeyService _keys;

    public ApiKeysController(IApiKeyService keys)
    {
        _keys = keys;
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<ApiKeyDto>>> GetAll()
        => Ok(await _keys.GetAllAsync());

    // The response holds the key itself; it is not shown again.
    [HttpPost]
    public async Task<ActionResult<CreatedApiKeyDto>> Create(CreateApiKeyDto dto)
    {
        try
        {
            return Ok(await _keys.CreateAsync(dto));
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
            await _keys.DeleteAsync(id);
            return NoContent();
        }
        catch (NotFoundException ex)
        {
            return NotFound(ex.Message);
        }
    }
}
