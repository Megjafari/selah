namespace BibleStudy.Application.DTOs;

public record RegisterDto(string Email, string Username, string Password);

public record LoginDto(string Username, string Password);

public record AuthResponseDto(string AccessToken, string RefreshToken);

public record RefreshRequestDto(string RefreshToken);

// The ID token (a JWT) that Google Identity Services gives the browser.
public record GoogleLoginDto(string IdToken);