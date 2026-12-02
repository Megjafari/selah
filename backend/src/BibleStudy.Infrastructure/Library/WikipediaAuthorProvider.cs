using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using BibleStudy.Application.DTOs;
using BibleStudy.Application.Interfaces;
using Microsoft.Extensions.Caching.Memory;

namespace BibleStudy.Infrastructure.Library;

// Authors through Wikipedia's REST API (free, no key): the page summary has a
// short description, the article's opening and a photo. A name that leads to
// a disambiguation page or to something that is not a writer ("Penguin") is
// searched for instead, keeping only writers with the same surname.
public partial class WikipediaAuthorProvider : IAuthorInfoProvider
{
    public const int MaxNameLength = 120;
    public const int MaxBiographyLength = 3000;
    private static readonly TimeSpan CacheDuration = TimeSpan.FromDays(7);

    private readonly HttpClient _httpClient;
    private readonly IMemoryCache _cache;

    public WikipediaAuthorProvider(HttpClient httpClient, IMemoryCache cache)
    {
        _httpClient = httpClient;
        _cache = cache;
        _httpClient.BaseAddress = new Uri("https://en.wikipedia.org/");
        _httpClient.Timeout = TimeSpan.FromSeconds(8);
        // Wikimedia asks API clients to say who they are.
        _httpClient.DefaultRequestHeaders.UserAgent.ParseAdd("Selah/1.0 (book notes app)");
    }

    public async Task<AuthorInfoDto?> FindAsync(string name)
    {
        var clean = Regex.Replace(name.Trim(), @"\s+", " ");
        if (clean.Length is 0 or > MaxNameLength)
            return null;

        var key = $"wikipedia:author:{clean.ToLowerInvariant()}";
        if (_cache.TryGetValue(key, out AuthorInfoDto? cached))
            return cached;

        var found = await LookUpAsync(clean);
        // Not found is remembered too, so the page doesn't ask again and again.
        _cache.Set(key, found, CacheDuration);
        return found;
    }

    private async Task<AuthorInfoDto?> LookUpAsync(string name)
    {
        var direct = await SummaryAsync(name.Replace(' ', '_'));
        if (direct is not null)
            return await WithBiographyAsync(direct);

        var surname = Surname(name);
        foreach (var title in await SearchAsync($"{name} author"))
        {
            if (Surname(Regex.Replace(title.Replace('_', ' '), @"\s*\(.*\)$", "")) != surname)
                continue;
            var page = await SummaryAsync(title);
            if (page is not null)
                return await WithBiographyAsync(page);
        }
        return null;
    }

    // The page's summary, when it is an ordinary page about a writer.
    private async Task<AuthorInfoDto?> SummaryAsync(string title)
    {
        using var response = await _httpClient.GetAsync(
            $"api/rest_v1/page/summary/{Uri.EscapeDataString(title)}");
        if (response.StatusCode == HttpStatusCode.NotFound)
            return null;
        response.EnsureSuccessStatusCode();

        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var root = doc.RootElement;
        if (Text(root, "type") != "standard")
            return null;
        var description = Text(root, "description");
        if (description is null || !WriterPattern().IsMatch(description))
            return null;
        var bio = Text(root, "extract");
        var url = root.TryGetProperty("content_urls", out var urls)
                  && urls.TryGetProperty("desktop", out var desktop)
            ? Text(desktop, "page")
            : null;
        if (string.IsNullOrWhiteSpace(bio) || url is null || !url.StartsWith("https://en.wikipedia.org/"))
            return null;

        string? photo = null;
        if (root.TryGetProperty("thumbnail", out var thumb))
        {
            var source = Text(thumb, "source");
            if (source is not null && Uri.TryCreate(source, UriKind.Absolute, out var uri)
                && uri.Scheme == "https" && uri.Host.EndsWith(".wikimedia.org"))
                photo = source;
        }

        // "John Piper (theologian)" is shown as John Piper.
        var name = Regex.Replace(Text(root, "title") ?? title.Replace('_', ' '), @"\s*\(.*\)$", "");
        return new AuthorInfoDto(name, description, bio.Trim(), photo, url);
    }

    // The article's introduction as plain text, when it says more than the
    // first paragraph; cut at a paragraph so it stays short. Without it the
    // author is still shown.
    private async Task<AuthorInfoDto> WithBiographyAsync(AuthorInfoDto author)
    {
        try
        {
            var title = Uri.UnescapeDataString(author.SourceUrl["https://en.wikipedia.org/wiki/".Length..]);
            using var response = await _httpClient.GetAsync(
                "w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&redirects=1"
                + $"&format=json&formatversion=2&titles={Uri.EscapeDataString(title)}");
            if (!response.IsSuccessStatusCode)
                return author;
            using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            if (!doc.RootElement.TryGetProperty("query", out var query)
                || !query.TryGetProperty("pages", out var pages)
                || pages.GetArrayLength() == 0)
                return author;
            var text = Text(pages[0], "extract");
            if (string.IsNullOrWhiteSpace(text))
                return author;

            var paragraphs = text.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            var kept = new List<string>();
            var length = 0;
            foreach (var paragraph in paragraphs)
            {
                if (kept.Count > 0 && length + paragraph.Length > MaxBiographyLength)
                    break;
                kept.Add(paragraph);
                length += paragraph.Length;
            }
            var biography = string.Join("\n\n", kept);
            if (biography.Length > MaxBiographyLength)
                biography = biography[..MaxBiographyLength].TrimEnd() + "…";
            // Only worth showing when it says more than the first paragraph.
            return biography.Length > author.Bio.Length + 40 ? author with { Biography = biography } : author;
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
        {
            return author;
        }
    }

    private async Task<IReadOnlyList<string>> SearchAsync(string query)
    {
        using var response = await _httpClient.GetAsync(
            $"w/rest.php/v1/search/page?q={Uri.EscapeDataString(query)}&limit=5");
        response.EnsureSuccessStatusCode();
        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        if (!doc.RootElement.TryGetProperty("pages", out var pages))
            return [];
        return pages.EnumerateArray()
            .Where(p => Text(p, "description") is { } d && WriterPattern().IsMatch(d))
            .Select(p => Text(p, "key"))
            .OfType<string>()
            .ToList();
    }

    // "John Piper (theologian)" -> "piper"
    private static string Surname(string name) => name.Trim().Split(' ')[^1].ToLowerInvariant();

    private static string? Text(JsonElement element, string property)
        => element.TryGetProperty(property, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;

    // Descriptions of people who write books.
    [GeneratedRegex(
        @"\b(writer|author|novelist|poet|theologian|philosopher|historian|scholar|pastor|preacher|minister|journalist|essayist|playwright|dramatist|cleric|priest|bishop|archbishop|evangelist|apologist|professor|academic|biographer|missionary|scientist|economist|psychologist|psychiatrist|sociologist|monk|nun|saint|reformer|mystic|educator|lecturer|critic|translator|physician|rabbi|teacher|activist|statesman|politician|entrepreneur|businessman|businesswoman|church father)",
        RegexOptions.IgnoreCase)]
    private static partial Regex WriterPattern();
}
