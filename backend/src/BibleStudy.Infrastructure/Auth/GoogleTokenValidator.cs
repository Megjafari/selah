using BibleStudy.Application.Interfaces;
using Google.Apis.Auth;
using Microsoft.Extensions.Configuration;

namespace BibleStudy.Infrastructure.Auth;

// Checks Google ID tokens with Google's own library: signature (against
// Google's published keys), issuer, expiry, and that the token was made
// for this app's client id.
public class GoogleTokenValidator : IGoogleTokenValidator
{
    private readonly string? _clientId;

    public GoogleTokenValidator(IConfiguration configuration)
    {
        var clientId = configuration["Google:ClientId"];
        _clientId = string.IsNullOrWhiteSpace(clientId) ? null : clientId.Trim();
    }

    public bool IsConfigured => _clientId is not null;

    public async Task<GoogleIdentity?> ValidateAsync(string idToken)
    {
        if (_clientId is null || string.IsNullOrWhiteSpace(idToken))
            return null;

        try
        {
            var payload = await GoogleJsonWebSignature.ValidateAsync(
                idToken,
                new GoogleJsonWebSignature.ValidationSettings { Audience = [_clientId] });

            if (string.IsNullOrEmpty(payload.Subject) || string.IsNullOrEmpty(payload.Email))
                return null;

            return new GoogleIdentity(payload.Subject, payload.Email, payload.EmailVerified, payload.Name);
        }
        catch (InvalidJwtException)
        {
            return null;
        }
    }
}
