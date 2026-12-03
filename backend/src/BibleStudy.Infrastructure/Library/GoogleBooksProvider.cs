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
        "items(id,volumeInfo(title,subtitle,authors,publisher,publishedDate,description,pageCount,categories,language,imageLinks/thumbnail))";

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

    public async Task<IReadOnlyList<BookSearchResultDto>> ByAuthorAsync(string author, string title)
    {
        var name = author.Replace("\"", "").Trim();
        var self = LibraryService.NormalizeTitle(title);
        return await CachedAsync($"googlebooks:author:{name.ToLowerInvariant()}:{self}", BrowseCacheDuration, async () =>
        {
            var json = await GetAsync($"inauthor:\"{name}\"", 40);
            var languages = Languages(json);
            var results = Parse(json).Where(r => r.CoverUrl is not null && r.Authors.Count > 0).ToList();

            // Google lists translations too: keep the language of the book's own
            // listing, or English when it is not among the results.
            var own = results.FirstOrDefault(r => LibraryService.NormalizeTitle(r.Title) == self);
            var language = own is not null && languages.GetValueOrDefault(own.Key) is { } l ? l : "en";
            return results
                .Where(r => languages.GetValueOrDefault(r.Key, language) == language
                    && LibraryService.NormalizeTitle(r.Title) != self)
                .GroupBy(r => LibraryService.NormalizeTitle(r.Title))
                .Select(g => g.First())
                .ToList();
        });
    }

    public async Task<IReadOnlyList<BookSearchResultDto>> SameThemeAsync(string googleBooksId, string title)
    {
        if (!LibraryService.IsValidGoogleBooksId(googleBooksId))
            return [];
        var self = LibraryService.NormalizeTitle(title);
        return await CachedAsync($"googlebooks:theme:{googleBooksId}", BrowseCacheDuration, async () =>
        {
            // Search results only say "Fiction"; the volume itself lists the
            // bookshop categories, e.g. "Fiction / Psychological".
            using var volume = JsonDocument.Parse(await GetVolumeAsync(googleBooksId, "volumeInfo(categories,language)"));
            if (!volume.RootElement.TryGetProperty("volumeInfo", out var info))
                return [];
            var language = GetString(info, "language") ?? "en";
            var lists = new List<List<BookSearchResultDto>>();
            foreach (var subject in ThemeSubjects(Strings(info, "categories").ToList()))
            {
                var json = await GetAsync($"subject:\"{subject.Replace("\"", "")}\"", 20);
                var languages = Languages(json);
                lists.Add(Parse(json)
                    .Where(r => r.CoverUrl is not null && r.Authors.Count > 0 && r.Description is not null
                        && languages.GetValueOrDefault(r.Key, language) == language
                        && LibraryService.NormalizeTitle(r.Title) != self)
                    .ToList());
            }

            // Take turns between the subjects, one edition of each book.
            return Interleave(lists)
                .GroupBy(r => LibraryService.NormalizeTitle(r.Title))
                .Select(g => g.First())
                .ToList();
        });
    }

    // Broad shelves that many books share; used only when nothing narrower is listed.
    private static readonly HashSet<string> BroadSubjects = ["classics", "literary", "general"];

    // The two narrowest of a volume's categories: the most parts first
    // ("X / Y / General" counts as "X / Y"), broad shelves last, otherwise
    // in Google's order.
    public static IReadOnlyList<string> ThemeSubjects(IReadOnlyList<string> categories)
        => categories
            .Select(c => c.Split('/', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries).ToList())
            .Select(parts => parts.Count > 1 && parts[^1].Equals("General", StringComparison.OrdinalIgnoreCase)
                ? parts[..^1]
                : parts)
            .Where(parts => parts.Count > 1)
            .Select((parts, index) => (Subject: string.Join(" / ", parts), Depth: parts.Count,
                Broad: BroadSubjects.Contains(parts[^1].ToLowerInvariant()), Index: index))
            .DistinctBy(c => c.Subject)
            .OrderBy(c => c.Broad)
            .ThenByDescending(c => c.Depth)
            .ThenBy(c => c.Index)
            .Take(2)
            .Select(c => c.Subject)
            .ToList();

    private static IEnumerable<T> Interleave<T>(IReadOnlyList<List<T>> lists)
    {
        for (var i = 0; lists.Any(l => i < l.Count); i++)
            foreach (var list in lists.Where(l => i < l.Count))
                yield return list[i];
    }

    private async Task<string> GetVolumeAsync(string id, string fields)
    {
        var url = $"volumes/{id}?fields={Uri.EscapeDataString(fields)}&key={Uri.EscapeDataString(_apiKey)}";
        var response = await _httpClient.GetAsync(url);
        if (!response.IsSuccessStatusCode)
            throw new HttpRequestException(
                $"Google Books request failed: {(int)response.StatusCode} {response.StatusCode}",
                null, response.StatusCode);
        return await response.Content.ReadAsStringAsync();
    }

    // Volume id → language code ("en", "pt-BR") for the listings that have one.
    private static Dictionary<string, string> Languages(string json)
    {
        using var doc = JsonDocument.Parse(json);
        var languages = new Dictionary<string, string>();
        if (!doc.RootElement.TryGetProperty("items", out var items) || items.ValueKind != JsonValueKind.Array)
            return languages;
        foreach (var item in items.EnumerateArray())
        {
            if (GetString(item, "id") is { } id && item.TryGetProperty("volumeInfo", out var info)
                && GetString(info, "language") is { } language)
                languages[id] = language;
        }
        return languages;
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
