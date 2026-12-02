using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using BibleStudy.Application.DTOs;
using BibleStudy.Application.Interfaces;
using BibleStudy.Application.Services;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;

namespace BibleStudy.Infrastructure.Library;

// Books through Google Books (https://developers.google.com/books/docs/v1/using).
// Results are real editions with publisher, description and categories.
// Needs GoogleBooks__ApiKey; answers are cached so the daily quota lasts.
public partial class GoogleBooksProvider : IBookSearchProvider
{
    public const int SearchLimit = 20;
    public const int BrowseLimit = 24;
    public const int MaxDescriptionLength = 4000;
    private static readonly TimeSpan SearchCacheDuration = TimeSpan.FromHours(6);
    private static readonly TimeSpan BrowseCacheDuration = TimeSpan.FromHours(24);

    private const string Fields =
        "items(id,volumeInfo(title,subtitle,authors,publisher,publishedDate,description,pageCount,categories,imageLinks/thumbnail))";

    private readonly HttpClient _httpClient;
    private readonly IMemoryCache _cache;
    private readonly string _apiKey;

    public GoogleBooksProvider(HttpClient httpClient, IConfiguration configuration, IMemoryCache cache)
    {
        _httpClient = httpClient;
        _cache = cache;
        _apiKey = configuration["GoogleBooks:ApiKey"] ?? "";
        _httpClient.BaseAddress = new Uri("https://www.googleapis.com/books/v1/");
        _httpClient.Timeout = TimeSpan.FromSeconds(10);
    }

    public static bool IsConfigured(IConfiguration configuration)
        => !string.IsNullOrWhiteSpace(configuration["GoogleBooks:ApiKey"]);

    public async Task<IReadOnlyList<BookSearchResultDto>> SearchAsync(string query)
    {
        var normalized = query.Trim().ToLowerInvariant();
        return await CachedAsync($"googlebooks:search:{normalized}", SearchCacheDuration, async () =>
        {
            // A bare ISBN finds the exact edition.
            var digits = normalized.Replace("-", "").Replace(" ", "");
            var q = IsbnPattern().IsMatch(digits) ? $"isbn:{digits}" : normalized;
            // Listings with neither an author nor a cover are mostly noise.
            var results = Parse(await GetAsync(q, SearchLimit))
                .Where(r => r.Authors.Count > 0 || r.CoverUrl is not null)
                .ToList();
            return Distinct(results, byPublisher: true);
        });
    }

    public async Task<IReadOnlyList<BookSearchResultDto>> BrowseAsync(DiscoverCategory category)
        => await CachedAsync($"googlebooks:browse:{category.Id}", BrowseCacheDuration, async () =>
        {
            // Only books that look complete: a cover, an author and a description.
            var results = Parse(await GetAsync(category.GoogleQuery, 40))
                .Where(r => r.CoverUrl is not null && r.Authors.Count > 0 && r.Description is not null)
                .ToList();
            return Distinct(results, byPublisher: false).Take(BrowseLimit).ToList();
        });

    public const int PageSize = 40;

    // Google lets a search page on to roughly the 1000th result.
    public const int MaxPage = 20;

    public async Task<DiscoverPageDto> BrowseAllAsync(DiscoverCategory category, BrowseQuery query)
    {
        var publisher = query.Publisher?.Trim().Replace("\"", "");
        var key = $"googlebooks:all:{category.Id}:{query.Page}:{publisher?.ToLowerInvariant()}:{query.Newest}";
        if (_cache.TryGetValue(key, out DiscoverPageDto? cached) && cached is not null)
            return cached;

        var q = category.GoogleQuery + (string.IsNullOrEmpty(publisher) ? "" : $" inpublisher:\"{publisher}\"");
        var json = await GetAsync(q, PageSize, query.Page * PageSize, query.Newest ? "newest" : "relevance");
        var all = Parse(json);
        var books = Distinct(
            all.Where(r => r.CoverUrl is not null && r.Authors.Count > 0).ToList(),
            byPublisher: true);
        var page = new DiscoverPageDto(books, all.Count >= PageSize / 2 && query.Page + 1 < MaxPage);
        _cache.Set(key, page, BrowseCacheDuration);
        return page;
    }

    public async Task<BookDetails?> FindDetailsAsync(string title, string? authors)
    {
        var firstAuthor = authors?.Split(',')[0].Trim();
        var q = $"intitle:\"{title.Replace("\"", "")}\""
            + (string.IsNullOrEmpty(firstAuthor) ? "" : $" inauthor:\"{firstAuthor.Replace("\"", "")}\"");
        var results = Parse(await GetAsync(q, 5));
        var match = results.FirstOrDefault(r => r.Description is not null) ?? results.FirstOrDefault();
        return match is null
            ? null
            : new BookDetails(
                match.Description,
                match.Publisher,
                match.Categories is { Count: > 0 } c ? string.Join(", ", c) : null,
                match.CoverUrl);
    }

    private async Task<string> GetAsync(string q, int max, int start = 0, string orderBy = "relevance")
    {
        var url = $"volumes?q={Uri.EscapeDataString(q)}&printType=books&orderBy={orderBy}"
            + $"&startIndex={start}&maxResults={max}&fields={Uri.EscapeDataString(Fields)}&key={Uri.EscapeDataString(_apiKey)}";
        var response = await _httpClient.GetAsync(url);
        if (!response.IsSuccessStatusCode)
            throw new HttpRequestException(
                $"Google Books request failed: {(int)response.StatusCode} {response.StatusCode}",
                null, response.StatusCode);
        return await response.Content.ReadAsStringAsync();
    }

    private async Task<IReadOnlyList<BookSearchResultDto>> CachedAsync(
        string key, TimeSpan duration, Func<Task<IReadOnlyList<BookSearchResultDto>>> load)
    {
        if (_cache.TryGetValue(key, out IReadOnlyList<BookSearchResultDto>? cached) && cached is not null)
            return cached;
        var results = await load();
        _cache.Set(key, results, duration);
        return results;
    }

    public static IReadOnlyList<BookSearchResultDto> Parse(string json)
    {
        using var doc = JsonDocument.Parse(json);
        if (!doc.RootElement.TryGetProperty("items", out var items) || items.ValueKind != JsonValueKind.Array)
            return [];

        var results = new List<BookSearchResultDto>();
        foreach (var item in items.EnumerateArray())
        {
            var id = GetString(item, "id");
            if (id is null || !LibraryService.IsValidGoogleBooksId(id)
                || !item.TryGetProperty("volumeInfo", out var info))
                continue;

            var title = GetString(info, "title")?.Trim();
            if (string.IsNullOrEmpty(title))
                continue;
            var subtitle = GetString(info, "subtitle")?.Trim();
            if (!string.IsNullOrEmpty(subtitle) && title.Length + subtitle.Length < 120)
                title = $"{title}: {subtitle}";

            var thumbnail = info.TryGetProperty("imageLinks", out var links) ? GetString(links, "thumbnail") : null;

            results.Add(new BookSearchResultDto(
                id,
                Truncate(title, LibraryService.MaxTitleLength),
                Strings(info, "authors").Distinct().Take(5).ToList(),
                Year(GetString(info, "publishedDate")),
                null,
                GetInt(info, "pageCount"),
                GoogleBooksId: id,
                CoverUrl: CoverUrl(thumbnail),
                Publisher: TruncateOrNull(GetString(info, "publisher")?.Trim(), LibraryService.MaxPublisherLength),
                Description: PlainText(GetString(info, "description")),
                Categories: Strings(info, "categories").Distinct().Take(5).ToList()));
        }

        return results;
    }

    // Google lists many editions of the same book; keep the first of each.
    private static IReadOnlyList<BookSearchResultDto> Distinct(IReadOnlyList<BookSearchResultDto> results, bool byPublisher)
        => results
            .GroupBy(r => (
                Title: r.Title.ToLowerInvariant(),
                Author: r.Authors.FirstOrDefault()?.ToLowerInvariant(),
                Publisher: byPublisher ? r.Publisher?.ToLowerInvariant() : null))
            .Select(g => g.First())
            .ToList();

    // Google's thumbnails come over http and with a page-curl effect.
    public static string? CoverUrl(string? thumbnail)
    {
        if (string.IsNullOrEmpty(thumbnail))
            return null;
        var url = thumbnail.Replace("http://", "https://").Replace("&edge=curl", "");
        return LibraryService.IsValidCoverUrl(url) ? url : null;
    }

    public static string? PlainText(string? html)
    {
        if (string.IsNullOrWhiteSpace(html))
            return null;
        var text = BreakTags().Replace(html, "\n");
        text = Tags().Replace(text, "");
        text = WebUtility.HtmlDecode(text);
        text = BlankLines().Replace(text, "\n\n").Trim();
        return text.Length == 0 ? null : Truncate(text, MaxDescriptionLength);
    }

    private static int? Year(string? date)
        => date is { Length: >= 4 } && int.TryParse(date[..4], out var year) && year > 0 ? year : null;

    private static string Truncate(string text, int max) => text.Length > max ? text[..max] : text;

    private static string? TruncateOrNull(string? text, int max)
        => string.IsNullOrEmpty(text) ? null : Truncate(text, max);

    private static IEnumerable<string> Strings(JsonElement item, string name)
        => item.TryGetProperty(name, out var a) && a.ValueKind == JsonValueKind.Array
            ? a.EnumerateArray()
                .Where(x => x.ValueKind == JsonValueKind.String)
                .Select(x => x.GetString()!.Trim())
                .Where(x => x.Length > 0)
            : [];

    private static string? GetString(JsonElement item, string name)
        => item.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    private static int? GetInt(JsonElement item, string name)
        => item.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out var n) && n > 0
            ? n
            : null;

    [GeneratedRegex("^(97[89])?[0-9]{9}[0-9Xx]$")]
    private static partial Regex IsbnPattern();

    [GeneratedRegex(@"<\s*(br|/p|/div|/li)\s*/?\s*>", RegexOptions.IgnoreCase)]
    private static partial Regex BreakTags();

    [GeneratedRegex("<[^>]+>")]
    private static partial Regex Tags();

    [GeneratedRegex(@"\n\s*\n\s*(\n\s*)*")]
    private static partial Regex BlankLines();
}
