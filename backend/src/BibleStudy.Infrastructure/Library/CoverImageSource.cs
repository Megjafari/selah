using System.Text.RegularExpressions;
using BibleStudy.Application.Interfaces;
using Microsoft.Extensions.Caching.Memory;

namespace BibleStudy.Infrastructure.Library;

// Fetches covers only from Google Books and Open Library, at the smallest
// size that still shows the colours, and keeps them in memory for a day.
public partial class CoverImageSource : ICoverImageSource
{
    public const int ThumbnailWidth = 48;
    public const int MaxBytes = 256 * 1024;
    private static readonly TimeSpan CacheDuration = TimeSpan.FromDays(1);

    private readonly HttpClient _httpClient;
    private readonly IMemoryCache _cache;

    public CoverImageSource(HttpClient httpClient, IMemoryCache cache)
    {
        _httpClient = httpClient;
        _cache = cache;
        _httpClient.Timeout = TimeSpan.FromSeconds(8);
    }

    public async Task<CoverImage?> GetThumbnailAsync(string? coverUrl, int? coverId)
    {
        var url = ThumbnailUrl(coverUrl, coverId);
        if (url is null)
            return null;

        var key = $"cover:thumb:{url}";
        if (_cache.TryGetValue(key, out CoverImage? cached))
            return cached;

        var image = await FetchAsync(url);
        _cache.Set(key, image, CacheDuration);
        return image;
    }

    // Google Books serves any width with fife=w…; Open Library has a small size.
    public static string? ThumbnailUrl(string? coverUrl, int? coverId)
    {
        if (coverUrl is not null
            && Uri.TryCreate(coverUrl, UriKind.Absolute, out var uri)
            && uri.Scheme == Uri.UriSchemeHttps
            && uri.Host == "books.google.com")
        {
            return $"{FifeParameter().Replace(coverUrl, "")}&fife=w{ThumbnailWidth}";
        }
        if (coverId is > 0)
            return $"https://covers.openlibrary.org/b/id/{coverId}-S.jpg";
        return null;
    }

    private async Task<CoverImage?> FetchAsync(string url)
    {
        using var response = await _httpClient.GetAsync(url, HttpCompletionOption.ResponseHeadersRead);
        var type = response.Content.Headers.ContentType?.MediaType;
        if (!response.IsSuccessStatusCode || type is null || !type.StartsWith("image/"))
            return null;
        if (response.Content.Headers.ContentLength > MaxBytes)
            return null;

        await using var stream = await response.Content.ReadAsStreamAsync();
        using var buffer = new MemoryStream();
        var chunk = new byte[16 * 1024];
        int read;
        while ((read = await stream.ReadAsync(chunk)) > 0)
        {
            if (buffer.Length + read > MaxBytes)
                return null;
            buffer.Write(chunk, 0, read);
        }
        return new CoverImage(buffer.ToArray(), type);
    }

    [GeneratedRegex("&fife=[^&]*")]
    private static partial Regex FifeParameter();
}
