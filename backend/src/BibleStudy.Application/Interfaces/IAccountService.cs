using BibleStudy.Application.DTOs;

namespace BibleStudy.Application.Interfaces;

// The signed-in user's own account: password, Google and deletion.
public interface IAccountService
{
    Task<AccountDto> GetAsync();

    // Signs out every other session and returns fresh tokens for this one.
    Task<AuthResponseDto> ChangePasswordAsync(ChangePasswordDto dto);

    Task LinkGoogleAsync(GoogleLoginDto dto);
    Task UnlinkGoogleAsync();
    Task DeleteAsync(DeleteAccountDto dto);
}
