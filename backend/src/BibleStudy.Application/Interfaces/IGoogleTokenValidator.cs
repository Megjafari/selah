namespace BibleStudy.Application.Interfaces;

// Who a Google ID token says the user is, once Google's signature,
// issuer, expiry and our client id (audience) have been checked.
public record GoogleIdentity(string Subject, string Email, bool EmailVerified, string? Name);

public interface IGoogleTokenValidator
{
    // False until Google:ClientId is configured.
    bool IsConfigured { get; }

    // Null when the token is not a valid Google ID token for this app.
    Task<GoogleIdentity?> ValidateAsync(string idToken);
}
