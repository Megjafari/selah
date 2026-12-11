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

        var identity = new ClaimsIdentity(
            [new Claim(ClaimTypes.NameIdentifier, stored.UserId.ToString()), new Claim(KeyClaim, stored.Id.ToString())],
            Scheme);
        return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), Scheme));
    }
}

// What a key may do: read, and draw a graph on a canvas, which only adds.
// Nothing that changes or deletes what is there, touches the account or
// makes keys, so a leaked key cannot destroy anything.
public static partial class ApiKeyAccess
{
    public static bool Allows(string method, string path)
    {
        if (HttpMethods.IsGet(method))
            return !path.StartsWith("/api/apikeys", StringComparison.OrdinalIgnoreCase)
                && !path.StartsWith("/api/account", StringComparison.OrdinalIgnoreCase);
        return HttpMethods.IsPost(method) && GraphPath().IsMatch(path);
    }

    [GeneratedRegex(@"^/api/boards/\d+/graph/?$", RegexOptions.IgnoreCase)]
    private static partial Regex GraphPath();
}
