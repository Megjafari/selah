using System.Text.Json;
using BibleStudy.Application.DTOs;
using BibleStudy.Application.Interfaces;
using BibleStudy.Application.Services;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;

namespace BibleStudy.Infrastructure.Library;

// Book search through Open Library, used when Google Books is not set up (https://openlibrary.org/dev/docs/api/search).
// Free and keyless. Results are cached briefly so typing the same search twice,
// or many users searching for the same book, does not hit Open Library again.
public class OpenLibrarySearchProvider : IBookSearchProvider
{
    public const int ResultLimit = 20;
    private static readonly TimeSpan CacheDuration = TimeSpan.FromHours(1);
    private const string Fields = "key,title,author_name,first_publish_year,cover_i,number_of_pages_median";

    private readonly HttpClient _httpClient;
    private readonly IMemoryCache _cache;

    public OpenLibrarySearchProvider(HttpClient httpClient, IConfiguration configuration, IMemoryCache cache)
    {
        _httpClient = httpClient;
        _cache = cache;
        _httpClient.BaseAddress = new Uri("https://openlibrary.org/");
        _httpClient.Timeout = TimeSpan.FromSeconds(10);

        // Open Library asks clients to identify themselves; set OpenLibrary__UserAgent
        // to "Selah (you@example.com)" for its higher rate limit.
        var userAgent = configuration["OpenLibrary:UserAgent"];
        _httpClient.DefaultRequestHeaders.UserAgent.ParseAdd(
            string.IsNullOrWhiteSpace(userAgent) ? "Selah/1.0" : userAgent);
    }

    public async Task<IReadOnlyList<BookSearchResultDto>> SearchAsync(string query)
    {
        var normalized = query.Trim().ToLowerInvariant();
        var cacheKey = $"openlibrary:search:{normalized}";
        if (_cache.TryGetValue(cacheKey, out IReadOnlyList<BookSearchResultDto>? cached) && cached is not null)
            return cached;

        var url = $"search.json?q={Uri.EscapeDataString(normalized)}&limit={ResultLimit}&fields={Fields}";
        var response = await _httpClient.GetAsync(url);
        if (!response.IsSuccessStatusCode)
            throw new HttpRequestException(
                $"Open Library search failed: {(int)response.StatusCode} {response.StatusCode}",
                null, response.StatusCode);

        var results = Parse(await response.Content.ReadAsStringAsync());
        _cache.Set(cacheKey, results, CacheDuration);
        return results;
    }

    // Open Library's subject pages: /subjects/theology.json.
    public async Task<IReadOnlyList<BookSearchResultDto>> BrowseAsync(DiscoverCategory category)
    {
        var cacheKey = $"openlibrary:subject:{category.Id}";
        if (_cache.TryGetValue(cacheKey, out IReadOnlyList<BookSearchResultDto>? cached) && cached is not null)
            return cached;

        var response = await _httpClient.GetAsync(
            $"subjects/{Uri.EscapeDataString(category.OpenLibrarySubject)}.json?limit=24");
        if (!response.IsSuccessStatusCode)
            throw new HttpRequestException(
                $"Open Library subject failed: {(int)response.StatusCode} {response.StatusCode}",
                null, response.StatusCode);

        var results = ParseSubject(await response.Content.ReadAsStringAsync());
        _cache.Set(cacheKey, results, TimeSpan.FromHours(24));
        return results;
    }

    // Open Library's subject pages, 40 at a time; publisher and order are not supported.
    public async Task<DiscoverPageDto> BrowseAllAsync(DiscoverCategory category, BrowseQuery query)
    {
        var cacheKey = $"openlibrary:subject:{category.Id}:{query.Page}";
        if (_cache.TryGetValue(cacheKey, out DiscoverPageDto? cached) && cached is not null)
            return cached;

        var response = await _httpClient.GetAsync(
            $"subjects/{Uri.EscapeDataString(category.OpenLibrarySubject)}.json?limit=40&offset={query.Page * 40}");
        if (!response.IsSuccessStatusCode)
            throw new HttpRequestException(
                $"Open Library subject failed: {(int)response.StatusCode} {response.StatusCode}",
                null, response.StatusCode);

        var books = ParseSubject(await response.Content.ReadAsStringAsync());
        var page = new DiscoverPageDto(books, books.Count >= 20);
        _cache.Set(cacheKey, page, TimeSpan.FromHours(24));
        return page;
    }

    // Open Library search has no descriptions.
    public Task<BookDetails?> FindDetailsAsync(string title, string? authors)
        => Task.FromResult<BookDetails?>(null);

    public Task<IReadOnlyList<BookSearchResultDto>> SameThemeAsync(string googleBooksId, string title)
        => Task.FromResult<IReadOnlyList<BookSearchResultDto>>([]);

    public async Task<IReadOnlyList<BookSearchResultDto>> ByAuthorAsync(string author, string title)
    {
        var self = LibraryService.NormalizeTitle(title);
        return (await SearchAsync(author))
            .Where(r => r.CoverId is not null && LibraryService.NormalizeTitle(r.Title) != self)
            .GroupBy(r => LibraryService.NormalizeTitle(r.Title))
            .Select(g => g.First())
            .ToList();
    }

    public static IReadOnlyList<BookSearchResultDto> ParseSubject(string json)
    {
        using var doc = JsonDocument.Parse(json);
        if (!doc.RootElement.TryGetProperty("works", out var works) || works.ValueKind != JsonValueKind.Array)
            return [];

        var results = new List<BookSearchResultDto>();
        foreach (var item in works.EnumerateArray())
        {
            var key = GetString(item, "key")?.Split('/').LastOrDefault();
            var title = GetString(item, "title")?.Trim();
            var coverId = GetInt(item, "cover_id");
            if (key is null || !LibraryService.IsValidOpenLibraryKey(key) || string.IsNullOrEmpty(title) || coverId is null)
                continue;

            var authors = item.TryGetProperty("authors", out var a) && a.ValueKind == JsonValueKind.Array
                ? a.EnumerateArray()
                    .Select(x => GetString(x, "name"))
                    .OfType<string>()
                    .Distinct()
                    .Take(5)
                    .ToList()
                : [];

            results.Add(new BookSearchResultDto(
                key,
                title.Length > LibraryService.MaxTitleLength ? title[..LibraryService.MaxTitleLength] : title,
                authors,
                GetInt(item, "first_publish_year"),
                coverId,
                null));
        }

        return results;
    }

    public static IReadOnlyList<BookSearchResultDto> Parse(string json)
    {
        using var doc = JsonDocument.Parse(json);
        if (!doc.RootElement.TryGetProperty("docs", out var docs) || docs.ValueKind != JsonValueKind.Array)
            return [];

        var results = new List<BookSearchResultDto>();
        foreach (var item in docs.EnumerateArray())
        {
            // "/works/OL45883W" -> "OL45883W"; skip anything that is not a work.
            var key = GetString(item, "key")?.Split('/').LastOrDefault();
            var title = GetString(item, "title")?.Trim();
            if (key is null || !LibraryService.IsValidOpenLibraryKey(key) || string.IsNullOrEmpty(title))
                continue;

            var authors = item.TryGetProperty("author_name", out var a) && a.ValueKind == JsonValueKind.Array
                ? a.EnumerateArray()
                    .Where(x => x.ValueKind == JsonValueKind.String)
                    .Select(x => x.GetString()!)
                    .Distinct()
                    .Take(5)
                    .ToList()
                : [];

            results.Add(new BookSearchResultDto(
                key,
                title.Length > LibraryService.MaxTitleLength ? title[..LibraryService.MaxTitleLength] : title,
                authors,
                GetInt(item, "first_publish_year"),
                GetInt(item, "cover_i"),
                GetInt(item, "number_of_pages_median")));
        }

        return results;
    }

    private static string? GetString(JsonElement item, string name)
        => item.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    private static int? GetInt(JsonElement item, string name)
        => item.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out var n) && n > 0
            ? n
            : null;
}
