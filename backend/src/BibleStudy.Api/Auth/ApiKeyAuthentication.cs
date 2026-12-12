using System.Security.Claims;
using System.Text.Encodings.Web;
using System.Text.RegularExpressions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Application.Services;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace BibleStudy.Api.Auth;

// Signs in requests that carry "Authorization: Bearer selah_…", a key the
// user made for an AI tool.
public class ApiKeyAuthentication : AuthenticationHandler<AuthenticationSchemeOptions>
{
    public const string Scheme = "ApiKey";
    // Marks a request signed in with a key, so ApiKeyAccess can limit it.
    public const string KeyClaim = "api_key";
    // Present when the key may also change and delete (ApiKey.FullAccess).
    public const string FullAccessClaim = "api_key_full";

    private readonly IApiKeyRepository _keys;

    public ApiKeyAuthentication(
        IOptionsMonitor<AuthenticationSchemeOptions> options,
        ILoggerFactory logger,
        UrlEncoder encoder,
        IApiKeyRepository keys)
        : base(options, logger, encoder)
    {
        _keys = keys;
    }

    public static bool HasKey(HttpRequest request)
        => request.Headers.Authorization.ToString().StartsWith("Bearer " + ApiKeyService.Prefix, StringComparison.Ordinal);

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        if (!HasKey(Request))
            return AuthenticateResult.NoResult();
        var key = Request.Headers.Authorization.ToString()["Bearer ".Length..].Trim();
        var stored = await ApiKeyService.FindValidAsync(_keys, key, DateTime.UtcNow);
        if (stored is null)
            return AuthenticateResult.Fail("Unknown or expired key.");

        List<Claim> claims = [new(ClaimTypes.NameIdentifier, stored.UserId.ToString()), new(KeyClaim, stored.Id.ToString())];
        if (stored.FullAccess)
            claims.Add(new(FullAccessClaim, "true"));
        var identity = new ClaimsIdentity(claims, Scheme);
        return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), Scheme));
    }
}

// What a key may do. Every key: read, and draw a graph on a canvas, which
// only adds, so a leaked key cannot destroy anything. A full-access key: also
// change and delete the user's notes, boards, drawings, highlights, plans and
// library. No key touches the account, sign-in or keys.
public static partial class ApiKeyAccess
{
    public static bool Allows(string method, string path, bool fullAccess = false)
    {
        // ".." could climb out of an allowed path (Kestrel resolves it first; this is a second guard).
        if (path.Contains("..")
            || path.StartsWith("/api/apikeys", StringComparison.OrdinalIgnoreCase)
            || path.StartsWith("/api/account", StringComparison.OrdinalIgnoreCase)
            || path.StartsWith("/api/auth", StringComparison.OrdinalIgnoreCase))
            return false;
        if (HttpMethods.IsGet(method))
            return true;
        if (fullAccess)
            return HttpMethods.IsPost(method) || HttpMethods.IsPut(method) || HttpMethods.IsDelete(method);
        return HttpMethods.IsPost(method) && GraphPath().IsMatch(path);
    }

    [GeneratedRegex(@"^/api/boards/\d+/graph/?$", RegexOptions.IgnoreCase)]
    private static partial Regex GraphPath();
}
