using System.Net;
using BibleStudy.Infrastructure.Library;
using Microsoft.Extensions.Caching.Memory;

namespace BibleStudy.Tests;

public class WikipediaAuthorProviderTests
{
    private static string Summary(string type, string title, string description, bool photo = true)
        => "{\"type\":\"" + type + "\",\"title\":\"" + title + "\",\"description\":\"" + description + "\","
           + "\"extract\":\"" + title + " was a writer.\","
           + (photo ? "\"thumbnail\":{\"source\":\"https://upload.wikimedia.org/x.jpg\"}," : "")
           + "\"content_urls\":{\"desktop\":{\"page\":\"https://en.wikipedia.org/wiki/" + title.Replace(' ', '_') + "\"}}}";

    private static (WikipediaAuthorProvider Provider, FakeHandler Handler) Create(
        Dictionary<string, (HttpStatusCode, string)> pages)
    {
        var handler = new FakeHandler(pages);
        return (new WikipediaAuthorProvider(new HttpClient(handler), new MemoryCache(new MemoryCacheOptions())), handler);
    }

    [Fact]
    public async Task FindAsync_ReturnsTheWriterByName()
    {
        var (provider, _) = Create(new()
        {
            ["/api/rest_v1/page/summary/C._S._Lewis"] =
                (HttpStatusCode.OK, Summary("standard", "C. S. Lewis", "British writer and lay theologian")),
        });

        var author = await provider.FindAsync("C. S.  Lewis");

        Assert.NotNull(author);
        Assert.Equal("C. S. Lewis", author.Name);
        Assert.Equal("British writer and lay theologian", author.Description);
        Assert.Equal("C. S. Lewis was a writer.", author.Bio);
        Assert.Equal("https://upload.wikimedia.org/x.jpg", author.PhotoUrl);
        Assert.Equal("https://en.wikipedia.org/wiki/C._S._Lewis", author.SourceUrl);
    }

    [Fact]
    public async Task FindAsync_AddsAShortBiography_FromTheArticleIntroduction()
    {
        var (provider, _) = Create(new()
        {
            ["/api/rest_v1/page/summary/C._S._Lewis"] =
                (HttpStatusCode.OK, Summary("standard", "C. S. Lewis", "British writer and lay theologian")),
            ["/w/api.php"] = (HttpStatusCode.OK, """
                {"query":{"pages":[{"title":"C. S. Lewis","extract":"C. S. Lewis was a writer.\nHe was a close friend of J. R. R. Tolkien and wrote more than thirty books.\n\nHis faith shaped his work."}]}}
                """),
        });

        var author = await provider.FindAsync("C. S. Lewis");

        Assert.NotNull(author);
        Assert.Equal("C. S. Lewis was a writer.", author.Bio);
        Assert.Equal(
            "C. S. Lewis was a writer.\n\nHe was a close friend of J. R. R. Tolkien and wrote more than thirty books.\n\nHis faith shaped his work.",
            author.Biography);
    }

    [Fact]
    public async Task FindAsync_LeavesOutTheBiography_WhenItSaysNoMore()
    {
        var (provider, _) = Create(new()
        {
            ["/api/rest_v1/page/summary/Jane_Austen"] =
                (HttpStatusCode.OK, Summary("standard", "Jane Austen", "English novelist")),
            ["/w/api.php"] = (HttpStatusCode.OK, """
                {"query":{"pages":[{"title":"Jane Austen","extract":"Jane Austen was a writer."}]}}
                """),
        });

        var author = await provider.FindAsync("Jane Austen");

        Assert.NotNull(author);
        Assert.Null(author.Biography);
    }

    [Fact]
    public async Task FindAsync_SearchesPastADisambiguationPage_KeepingTheSameSurname()
    {
        var (provider, _) = Create(new()
        {
            ["/api/rest_v1/page/summary/John_Piper"] =
                (HttpStatusCode.OK, Summary("disambiguation", "John Piper", "Topics referred to by the same term")),
            ["/w/rest.php/v1/search/page"] = (HttpStatusCode.OK, """
                {"pages":[
                  {"key":"Piper_Kerman","description":"American author (born 1969)"},
                  {"key":"John_Piper_(theologian)","description":"American pastor and writer (born 1946)"}
                ]}
                """),
            ["/api/rest_v1/page/summary/Piper_Kerman"] =
                (HttpStatusCode.OK, Summary("standard", "Piper Kerman", "American author")),
            ["/api/rest_v1/page/summary/John_Piper_(theologian)"] =
                (HttpStatusCode.OK, Summary("standard", "John Piper (theologian)", "American pastor and writer")),
        });

        var author = await provider.FindAsync("John Piper");

        // Piper Kerman is a writer too, but Piper is not her surname.
        Assert.NotNull(author);
        Assert.Equal("John Piper", author.Name);
        Assert.Equal("https://en.wikipedia.org/wiki/John_Piper_(theologian)", author.SourceUrl);
    }

    [Fact]
    public async Task FindAsync_IgnoresPagesThatAreNotAboutWriters()
    {
        var (provider, _) = Create(new()
        {
            ["/api/rest_v1/page/summary/Penguin"] =
                (HttpStatusCode.OK, Summary("standard", "Penguin", "Family of aquatic flightless birds")),
            ["/w/rest.php/v1/search/page"] = (HttpStatusCode.OK, """{"pages":[]}"""),
        });

        Assert.Null(await provider.FindAsync("Penguin"));
    }

    [Fact]
    public async Task FindAsync_RemembersTheAnswer_IncludingNotFound()
    {
        var (provider, handler) = Create(new()
        {
            ["/w/rest.php/v1/search/page"] = (HttpStatusCode.OK, """{"pages":[]}"""),
        });

        Assert.Null(await provider.FindAsync("Nobody Known"));
        var calls = handler.Calls;
        Assert.Null(await provider.FindAsync("nobody known"));
        Assert.Equal(calls, handler.Calls);
    }

    [Fact]
    public async Task FindAsync_DropsPhotosFromOtherHosts()
    {
        var body = Summary("standard", "Jane Austen", "English novelist", photo: false)
            .Replace("\"content_urls\"", "\"thumbnail\":{\"source\":\"http://evil.example/x.jpg\"},\"content_urls\"");
        var (provider, _) = Create(new()
        {
            ["/api/rest_v1/page/summary/Jane_Austen"] = (HttpStatusCode.OK, body),
        });

        var author = await provider.FindAsync("Jane Austen");

        Assert.NotNull(author);
        Assert.Null(author.PhotoUrl);
    }

    private sealed class FakeHandler(Dictionary<string, (HttpStatusCode Status, string Body)> pages)
        : HttpMessageHandler
    {
        public int Calls { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Calls++;
            var path = Uri.UnescapeDataString(request.RequestUri!.AbsolutePath);
            var (status, body) = pages.TryGetValue(path, out var page) ? page : (HttpStatusCode.NotFound, "{}");
            return Task.FromResult(new HttpResponseMessage(status) { Content = new StringContent(body) });
        }
    }
}
