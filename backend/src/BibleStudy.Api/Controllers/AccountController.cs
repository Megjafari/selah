using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace BibleStudy.Api.Controllers;

// The signed-in user's own account. The actions that check a password or
// change how the account signs in are rate limited like the auth endpoints;
// reading the account is not.
[Authorize]
[ApiController]
[Route("api/[controller]")]
public class AccountController : ControllerBase
{
    private readonly IAccountService _account;

    public AccountController(IAccountService account)
    {
        _account = account;
    }

    [HttpGet]
    public Task<ActionResult<AccountDto>> Get()
        => Handle<AccountDto>(async () => Ok(await _account.GetAsync()));

    // Changes the password (or sets a first one). Other sessions are signed
    // out; the response holds fresh tokens for this one.
    [HttpPut("password")]
    [EnableRateLimiting("auth")]
    public Task<ActionResult<AuthResponseDto>> ChangePassword(ChangePasswordDto dto)
        => Handle<AuthResponseDto>(async () => Ok(await _account.ChangePasswordAsync(dto)));

    // Connects a Google account, given an ID token from Google's button.
    [HttpPost("google")]
    [EnableRateLimiting("auth")]
    public Task<ActionResult<AccountDto>> LinkGoogle(GoogleLoginDto dto)
        => Handle<AccountDto>(async () =>
        {
            await _account.LinkGoogleAsync(dto);
            return Ok(await _account.GetAsync());
        });

    [HttpDelete("google")]
    [EnableRateLimiting("auth")]
    public Task<ActionResult<AccountDto>> UnlinkGoogle()
        => Handle<AccountDto>(async () =>
        {
            await _account.UnlinkGoogleAsync();
            return Ok(await _account.GetAsync());
        });

    // Deletes the account and all its data. Cannot be undone.
    [HttpDelete]
    [EnableRateLimiting("auth")]
    public Task<ActionResult<AccountDto>> Delete(DeleteAccountDto dto)
        => Handle<AccountDto>(async () =>
        {
            await _account.DeleteAsync(dto);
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
        catch (UnauthorizedException ex)
        {
            // 403, not 401: the session is fine, the password check failed.
            return StatusCode(StatusCodes.Status403Forbidden, ex.Message);
        }
        catch (ConflictException ex)
        {
            return Conflict(ex.Message);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(ex.Message);
        }
        catch (InvalidOperationException ex)
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable, ex.Message);
        }
    }
}
