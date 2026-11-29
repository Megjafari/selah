using System.Net;
using BibleStudy.Infrastructure.Library;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using NSubstitute;

namespace BibleStudy.Tests;

public class OpenLibrarySearchProviderTests
{
    private const string SearchJson = """
        {"numFound":3,"docs":[
          {"key":"/works/OL1W","title":"Mere Christianity","author_name":["C.S. Lewis","C.S. Lewis"],
           "first_publish_year":1952,"cover_i":12345,"number_of_pages_median":227},
          {"key":"/books/OL2M","title":"An edition, not a work"},
          {"key":"/works/OL3W","title":"No extras","cover_i":-1}
        ]}
        """;

    private static (OpenLibrarySearchProvider Provider, FakeHandler Handler) Create(
        HttpStatusCode status = HttpStatusCode.OK, string body = SearchJson)
    {
        var handler = new FakeHandler(status, body);
        var provider = new OpenLibrarySearchProvider(
            new HttpClient(handler), Substitute.For<IConfiguration>(), new MemoryCache(new MemoryCacheOptions()));
        return (provider, handler);
    }

    [Fact]
    public async Task SearchAsync_ParsesWorksAndSkipsOtherKeys()
    {
        var (provider, _) = Create();

        var results = await provider.SearchAsync("mere christianity");

        Assert.Equal(["OL1W", "OL3W"], results.Select(r => r.Key));
        var first = results[0];
        Assert.Equal("Mere Christianity", first.Title);
        Assert.Equal(["C.S. Lewis"], first.Authors);
        Assert.Equal(1952, first.FirstPublishYear);
        Assert.Equal(12345, first.CoverId);
        Assert.Equal(227, first.PageCount);
        Assert.Empty(results[1].Authors);
        Assert.Null(results[1].CoverId);
    }

    [Fact]
    public async Task SearchAsync_EscapesQueryAndCachesIgnoringCase()
    {
        var (provider, handler) = Create();

        await provider.SearchAsync("C.S. Lewis & friends");
        await provider.SearchAsync("c.s. lewis & FRIENDS");

        Assert.Equal(1, handler.Calls);
        Assert.Contains("q=c.s.%20lewis%20%26%20friends", handler.LastUri!.Query);
        Assert.Equal("openlibrary.org", handler.LastUri.Host);
    }

    [Fact]
    public async Task SearchAsync_Throws_AndDoesNotCacheFailures()
    {
        var (provider, handler) = Create(HttpStatusCode.ServiceUnavailable, "");

        await Assert.ThrowsAsync<HttpRequestException>(() => provider.SearchAsync("x y"));
        await Assert.ThrowsAsync<HttpRequestException>(() => provider.SearchAsync("x y"));
        Assert.Equal(2, handler.Calls);
    }

    [Fact]
    public void Parse_ReturnsEmpty_WhenDocsAreMissing()
    {
        Assert.Empty(OpenLibrarySearchProvider.Parse("{}"));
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
