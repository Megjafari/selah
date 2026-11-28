using System.Text.Json;
using BibleStudy.Application.DTOs;
using BibleStudy.Application.Interfaces;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;

namespace BibleStudy.Infrastructure.Bible;

public class BibleApiTextProvider : IBibleTextProvider
{
    private static readonly TimeSpan CacheDuration = TimeSpan.FromHours(24);

    // USFM book ids as used by API.Bible: GEN, EXO, 1SA, 2KI, JHN, ...
    private static readonly Regex BookIdPattern = new("^[1-4]?[A-Z]{2,3}$", RegexOptions.Compiled);
    private const int MaxChapter = 150;

    private readonly HttpClient _httpClient;
    private readonly IMemoryCache _cache;

    // Maps a user-facing translation code to its API.Bible bible ID.
    private static readonly Dictionary<string, string> Translations = new(StringComparer.OrdinalIgnoreCase)
    {
        ["kjv"] = "de4e12af7f28f599-01",
        ["skb"] = "fa4317c59f0825e0-01"
    };

    public BibleApiTextProvider(HttpClient httpClient, IConfiguration configuration, IMemoryCache cache)
    {
        _httpClient = httpClient;
        _cache = cache;
        _httpClient.BaseAddress = new Uri("https://api.scripture.api.bible/");
        _httpClient.DefaultRequestHeaders.Add("api-key", configuration["BibleApi:ApiKey"]);
    }

    public Task<BibleChapterDto> GetChapterAsync(string book, int chapter, string translation)
    {
        var bibleId = ResolveTranslation(translation);
        ValidateBook(book);
        if (chapter < 1 || chapter > MaxChapter)
            throw new ArgumentException($"Chapter must be between 1 and {MaxChapter}.");

        var url = $"v1/bibles/{bibleId}/chapters/{book}.{chapter}" +
                  "?content-type=json&include-verse-numbers=true";

        return GetCachedAsync(url, $"{book} {chapter} ({translation})",
            json => ParseChapter(json, book, chapter, translation));
    }

    public Task<IEnumerable<BibleBookDto>> GetBooksAsync(string translation)
    {
        var bibleId = ResolveTranslation(translation);

        return GetCachedAsync($"v1/bibles/{bibleId}/books", $"books ({translation})", ParseBooks);
    }

    public Task<IEnumerable<int>> GetChaptersAsync(string book, string translation)
    {
        var bibleId = ResolveTranslation(translation);
        ValidateBook(book);

        return GetCachedAsync($"v1/bibles/{bibleId}/books/{book}/chapters",
            $"chapters for {book} ({translation})", ParseChapters);
    }

    private static string ResolveTranslation(string translation)
    {
        if (!Translations.TryGetValue(translation, out var bibleId))
            throw new ArgumentException("Unknown translation.");
        return bibleId;
    }

    // The book id is placed in the upstream URL path, so it must never contain
    // anything but a plain book code (no '/', '.', '..', query characters).
    private static void ValidateBook(string book)
    {
        if (string.IsNullOrEmpty(book) || !BookIdPattern.IsMatch(book))
            throw new ArgumentException("Unknown book.");
    }

    // Scripture text does not change, so responses are cached. This keeps the
    // API.Bible quota safe and makes repeated reads instant.
    private async Task<T> GetCachedAsync<T>(string url, string description, Func<string, T> parse)
    {
        if (_cache.TryGetValue(url, out T? cached) && cached is not null)
            return cached;

        var response = await _httpClient.GetAsync(url);
        if (!response.IsSuccessStatusCode)
            throw new HttpRequestException(
                $"Failed to fetch {description}: {(int)response.StatusCode} {response.StatusCode}",
                null, response.StatusCode);

        var json = await response.Content.ReadAsStringAsync();
        var result = parse(json);

        _cache.Set(url, result, CacheDuration);
        return result;
    }

    private static IEnumerable<BibleBookDto> ParseBooks(string json)
    {
        using var doc = JsonDocument.Parse(json);
        var data = doc.RootElement.GetProperty("data");

        var books = new List<BibleBookDto>();
        var reachedNewTestament = false;

        foreach (var item in data.EnumerateArray())
        {
            var id = item.GetProperty("id").GetString()!;
            var name = item.GetProperty("name").GetString() ?? id;

            // Everything from Matthew onward is the New Testament.
            if (id == "MAT")
                reachedNewTestament = true;

            books.Add(new BibleBookDto(id, name, reachedNewTestament ? "NT" : "OT"));
        }

        return books;
    }

    private static IEnumerable<int> ParseChapters(string json)
    {
        using var doc = JsonDocument.Parse(json);
        var data = doc.RootElement.GetProperty("data");

        var chapters = new List<int>();
        foreach (var item in data.EnumerateArray())
        {
            var number = item.GetProperty("number").GetString();
            // API.Bible includes an "intro" chapter; skip non-numeric.
            if (int.TryParse(number, out var n))
                chapters.Add(n);
        }

        return chapters;
    }

    private static BibleChapterDto ParseChapter(string json, string book, int chapter, string translation)
    {
        using var doc = JsonDocument.Parse(json);
        var data = doc.RootElement.GetProperty("data");

        var reference = data.GetProperty("reference").GetString() ?? $"{book} {chapter}";
        var copyright = data.TryGetProperty("copyright", out var c) ? c.GetString() ?? "" : "";

        var verses = new List<BibleVerseDto>();
        var currentVerse = 0;
        var currentText = new System.Text.StringBuilder();

        void Walk(JsonElement element)
        {
            var type = element.GetProperty("type").GetString();
            var name = element.TryGetProperty("name", out var n) ? n.GetString() : null;

            if (type == "tag" && name == "verse")
            {
                // A new verse marker: store the verse we were building.
                if (currentVerse > 0)
                    verses.Add(new BibleVerseDto(currentVerse, currentText.ToString().Trim()));

                currentVerse = int.Parse(element.GetProperty("attrs").GetProperty("number").GetString()!);
                currentText.Clear();
                return;
            }

            if (type == "text" && currentVerse > 0)
            {
                // Any text belonging to the current verse, including quoted speech.
                currentText.Append(element.GetProperty("text").GetString());
            }

            // Recurse into nested items (verses can contain sub-paragraphs).
            if (element.TryGetProperty("items", out var items))
            {
                foreach (var child in items.EnumerateArray())
                    Walk(child);
            }
        }

        foreach (var para in data.GetProperty("content").EnumerateArray())
            Walk(para);

        // Add the final verse once traversal ends.
        if (currentVerse > 0)
            verses.Add(new BibleVerseDto(currentVerse, currentText.ToString().Trim()));

        return new BibleChapterDto(reference, book, chapter, translation, copyright, verses);
    }
}