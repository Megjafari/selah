namespace BibleStudy.Api.Auth;

public static class ClientIp
{
    // Production traffic arrives through a Cloudflare Tunnel, so the socket
    // address is the tunnel/proxy, not the visitor. Cloudflare sets
    // CF-Connecting-IP to the real client; fall back to the connection address
    // (already resolved from X-Forwarded-For by UseForwardedHeaders) otherwise.
    public static string Get(HttpContext httpContext)
    {
        var cfIp = httpContext.Request.Headers["CF-Connecting-IP"].ToString();
        if (!string.IsNullOrWhiteSpace(cfIp))
            return cfIp;

        return httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
    }
}
