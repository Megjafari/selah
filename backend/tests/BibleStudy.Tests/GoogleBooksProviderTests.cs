using System.Net;
using BibleStudy.Application.DTOs;
using BibleStudy.Application.Services;
using BibleStudy.Infrastructure.Library;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using NSubstitute;

namespace BibleStudy.Tests;

public class GoogleBooksProviderTests
{
    private const string VolumesJson = """
        {"items":[
          {"id":"SNh4DwAAQBAJ","volumeInfo":{"title":"Crime and Punishment","authors":["Fyodor Dostoevsky"],
            "publisher":"Penguin Classics","publishedDate":"2003-01-30","pageCount":720,
            "description":"<p>A young man commits a murder &amp; <b>pays</b>.</p><p>Second part.</p>",
            "categories":["Fiction"],
            "imageLinks":{"thumbnail":"http://books.google.com/books/content?id=SNh4DwAAQBAJ&printsec=frontcover&img=1&zoom=1&edge=curl&source=gbs_api"}}},
          {"id":"dup1AAAAQBAJ","volumeInfo":{"title":"Crime and Punishment","authors":["Fyodor Dostoevsky"],
            "publisher":"Penguin Classics","publishedDate":"2003"}},
          {"id":"oxford1QBAJ","volumeInfo":{"title":"Crime and Punishment","authors":["Fyodor Dostoevsky"],
            "publisher":"Oxford University Press","publishedDate":"2017"}},
          {"id":"bad id!","volumeInfo":{"title":"Not a valid id"}},
          {"id":"noauthorQBAJ","volumeInfo":{"title":"Bibeln","publishedDate":"1920"}},
          {"id":"notitleQBAJ","volumeInfo":{"authors":["Nobody"]}}
        ]}
        """;

    private static (GoogleBooksProvider Provider, FakeHandler Handler) Create(
        HttpStatusCode status = HttpStatusCode.OK, string body = VolumesJson)
    {
        var handler = new FakeHandler(status, body);
        var config = Substitute.For<IConfiguration>();
        config["GoogleBooks:ApiKey"].Returns("test-key");
        var provider = new GoogleBooksProvider(new HttpClient(handler), config, new MemoryCache(new MemoryCacheOptions()));
        return (provider, handler);
    }

    [Fact]
    public async Task SearchAsync_ReturnsEditionsWithPublisherAndDescription()
    {
        var (provider, handler) = Create();

        var results = await provider.SearchAsync("crime and punishment penguin");

        // One per edition: the second Penguin listing is a duplicate, and a
        // listing with no author or cover is left out.
        Assert.Equal(["SNh4DwAAQBAJ", "oxford1QBAJ"], results.Select(r => r.Key));
        var penguin = results[0];
        Assert.Equal("SNh4DwAAQBAJ", penguin.GoogleBooksId);
        Assert.Equal("Penguin Classics", penguin.Publisher);
        Assert.Equal(2003, penguin.FirstPublishYear);
        Assert.Equal(720, penguin.PageCount);
        Assert.Equal("A young man commits a murder & pays.\nSecond part.", penguin.Description);
        Assert.Equal(["Fiction"], penguin.Categories);
        Assert.Equal(
            "https://books.google.com/books/content?id=SNh4DwAAQBAJ&printsec=frontcover&img=1&zoom=1&source=gbs_api",
            penguin.CoverUrl);
        Assert.Contains("key=test-key", handler.LastUri!.Query);
    }

    [Fact]
    public async Task SearchAsync_LooksUpIsbnExactly()
    {
        var (provider, handler) = Create();

        await provider.SearchAsync("978-0-14-044913-6");

        Assert.Contains("q=isbn%3A9780140449136", handler.LastUri!.Query);
    }

    [Fact]
    public async Task SearchAsync_CachesResults()
    {
        var (provider, handler) = Create();

        await provider.SearchAsync("Crime and punishment");
        await provider.SearchAsync("crime and punishment ");

        Assert.Equal(1, handler.Calls);
    }

    [Fact]
    public async Task SearchAsync_Throws_WhenGoogleFails()
    {
        var (provider, _) = Create(HttpStatusCode.TooManyRequests, "{}");

        await Assert.ThrowsAsync<HttpRequestException>(() => provider.SearchAsync("anything"));
    }

    [Fact]
    public async Task BrowseAsync_KeepsOnlyCompleteBooks()
    {
        var (provider, handler) = Create();

        var results = await provider.BrowseAsync(DiscoverCategories.Find("classics")!);

        Assert.Equal(["SNh4DwAAQBAJ"], results.Select(r => r.Key));
        Assert.Contains("subject:\"Fiction / Classics\"", Uri.UnescapeDataString(handler.LastUri!.Query));
    }

    [Fact]
    public async Task BrowseAllAsync_PagesAndNarrowsByPublisher()
    {
        var (provider, handler) = Create();

        var page = await provider.BrowseAllAsync(
            DiscoverCategories.Find("classics")!, new BrowseQuery(2, "Penguin", Newest: true));

        var query = Uri.UnescapeDataString(handler.LastUri!.Query);
        Assert.Contains("startIndex=80", query);
        Assert.Contains("orderBy=newest", query);
        Assert.Contains("inpublisher:\"Penguin\"", query);
        // Only books with a cover and an author; few results means no more pages.
        Assert.Equal(["SNh4DwAAQBAJ"], page.Books.Select(b => b.Key));
        Assert.False(page.HasMore);
    }

    [Fact]
    public async Task FindDetailsAsync_SearchesByTitleAndFirstAuthor()
    {
        var (provider, handler) = Create();

        var details = await provider.FindDetailsAsync("Crime and Punishment", "Fyodor Dostoevsky, Someone Else");

        Assert.Equal("Penguin Classics", details!.Publisher);
        Assert.StartsWith("A young man", details.Description);
        var query = Uri.UnescapeDataString(handler.LastUri!.Query);
        Assert.Contains("intitle:\"Crime and Punishment\" inauthor:\"Fyodor Dostoevsky\"", query);
    }

    [Fact]
    public async Task ByAuthorAsync_KeepsOtherBooksInTheBooksLanguage()
    {
        const string json = """
            {"items":[
              {"id":"divorcePTBR","volumeInfo":{"title":"O grande divórcio","authors":["C.S. Lewis"],"language":"pt-BR",
                "imageLinks":{"thumbnail":"http://books.google.com/books/content?id=divorcePTBR&img=1"}}},
              {"id":"mereXAAQBAJ","volumeInfo":{"title":"Mere Christianity","authors":["C.S. Lewis"],"language":"en",
                "imageLinks":{"thumbnail":"http://books.google.com/books/content?id=mereXAAQBAJ&img=1"}}},
              {"id":"loves1AAQBAJ","volumeInfo":{"title":"The Four Loves","authors":["C.S. Lewis"],"language":"en",
                "imageLinks":{"thumbnail":"http://books.google.com/books/content?id=loves1AAQBAJ&img=1"}}},
              {"id":"loves2AAQBAJ","volumeInfo":{"title":"The Four Loves: Anniversary","authors":["C.S. Lewis"],"language":"en",
                "imageLinks":{"thumbnail":"http://books.google.com/books/content?id=loves2AAQBAJ&img=1"}}},
              {"id":"nocoverQBAJ","volumeInfo":{"title":"Miracles","authors":["C.S. Lewis"],"language":"en"}}
            ]}
            """;
        var (provider, handler) = Create(body: json);

        var results = await provider.ByAuthorAsync("C.S. Lewis", "Mere Christianity");

        // Not the book itself, the translation, a second edition or a listing without a cover.
        Assert.Equal(["loves1AAQBAJ"], results.Select(r => r.Key));
        Assert.Contains("inauthor:\"C.S. Lewis\"", Uri.UnescapeDataString(handler.LastUri!.Query));

        await provider.ByAuthorAsync("C.S. Lewis", "Mere Christianity");
        Assert.Equal(1, handler.Calls);
    }

    [Fact]
    public void ThemeSubjects_PicksTheNarrowestCategories()
    {
        Assert.Equal(
            ["Fiction / Fantasy / Epic", "Fiction / Fantasy"],
            GoogleBooksProvider.ThemeSubjects(["Fiction / Classics", "Fiction / Fantasy / General", "Fiction / Fantasy / Epic"]));
        Assert.Equal(
            ["Fiction / Psychological", "Fiction / Classics"],
            GoogleBooksProvider.ThemeSubjects(["Fiction / Classics", "Fiction / Literary", "Fiction / Psychological"]));
        Assert.Empty(GoogleBooksProvider.ThemeSubjects(["Fiction", "Religion / General"]));
    }

    [Fact]
    public async Task SameThemeAsync_SearchesTheVolumesNarrowestSubject()
    {
        const string json = """
            {"volumeInfo":{"categories":["Fiction / Classics","Fiction / Psychological"],"language":"en"},
             "items":[
              {"id":"crimeXAAQBAJ","volumeInfo":{"title":"Crime and Punishment","authors":["Fyodor Dostoevsky"],"language":"en",
                "description":"x","imageLinks":{"thumbnail":"http://books.google.com/books/content?id=crimeXAAQBAJ&img=1"}}},
              {"id":"strangerQBAJ","volumeInfo":{"title":"The Stranger","authors":["Albert Camus"],"language":"en",
                "description":"x","imageLinks":{"thumbnail":"http://books.google.com/books/content?id=strangerQBAJ&img=1"}}},
              {"id":"etrangerQBAJ","volumeInfo":{"title":"L'Étranger","authors":["Albert Camus"],"language":"fr",
                "description":"x","imageLinks":{"thumbnail":"http://books.google.com/books/content?id=etrangerQBAJ&img=1"}}},
              {"id":"nodescQBAJA","volumeInfo":{"title":"Hunger","authors":["Knut Hamsun"],"language":"en",
                "imageLinks":{"thumbnail":"http://books.google.com/books/content?id=nodescQBAJA&img=1"}}}
            ]}
            """;
        var (provider, handler) = Create(body: json);

        var results = await provider.SameThemeAsync("crimeXAAQBAJ", "Crime and Punishment");

        // The volume, then one search per subject (the same answer here).
        Assert.Equal(["strangerQBAJ"], results.Select(r => r.Key));
        Assert.Equal(3, handler.Calls);
        Assert.Contains("subject:\"Fiction / Classics\"", Uri.UnescapeDataString(handler.LastUri!.Query));
    }

    [Fact]
    public async Task Parse_ReturnsEmpty_WhenNothingFound()
    {
        Assert.Empty(GoogleBooksProvider.Parse("{\"totalItems\":0}"));
        await Task.CompletedTask;
    }

    private sealed class FakeHandler(HttpStatusCode status, string body) : HttpMessageHandler
    {
        public int Calls { get; private set; }
        public Uri? LastUri { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Calls++;
            LastUri = request.RequestUri;
            return Task.FromResult(new HttpResponseMessage(status) { Content = new StringContent(body) });
        }
    }
}
