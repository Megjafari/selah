namespace BibleStudy.Application.DTOs;

public record AccountDto(string Username, string Email, string Name, bool HasPassword, bool GoogleLinked);

// CurrentPassword is required when the account already has a password;
// an account that only signs in with Google can set its first one without it.
public record ChangePasswordDto(string? CurrentPassword, string NewPassword);

// Password confirms it for an account with one; an account that only signs
// in with Google confirms by typing its username instead.
public record DeleteAccountDto(string? Password = null, string? ConfirmUsername = null);
