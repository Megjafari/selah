using System.Net;
using System.Net.Http.Headers;
using BibleStudy.Infrastructure.Library;
using Microsoft.Extensions.Caching.Memory;

namespace BibleStudy.Tests;

public class CoverImageSourceTests
{
    private const string Google = "https://books.google.com/books/content?id=abc&printsec=frontcover&img=1&zoom=1";

    [Fact]
    public void ThumbnailUrl_AsksGoogleForASmallCover()
    {
        Assert.Equal($"{Google}&fife=w48", CoverImageSource.ThumbnailUrl($"{Google}&fife=w400", null));
    }

    [Fact]
    public void ThumbnailUrl_UsesOpenLibraryForACoverId()
    {
        Assert.Equal("https://covers.openlibrary.org/b/id/42-S.jpg", CoverImageSource.ThumbnailUrl(null, 42));
    }

    [Theory]
    [InlineData("http://books.google.com/books/content?id=abc")]
    [InlineData("https://evil.example/books/content?id=abc")]
    [InlineData("https://books.google.com.evil.example/x")]
    [InlineData(null)]
    public void ThumbnailUrl_FetchesNothingFromOtherPlaces(string? url)
    {
        Assert.Null(CoverImageSource.ThumbnailUrl(url, null));
    }

    [Fact]
    public async Task GetThumbnailAsync_ReturnsTheImageAndCachesIt()
    {
        var handler = new FakeHandler(HttpStatusCode.OK, "image/jpeg", new byte[] { 1, 2, 3 });
        var source = new CoverImageSource(new HttpClient(handler), new MemoryCache(new MemoryCacheOptions()));

        var first = await source.GetThumbnailAsync(Google, null);
        var second = await source.GetThumbnailAsync(Google, null);

        Assert.NotNull(first);
        Assert.Equal(new byte[] { 1, 2, 3 }, first.Bytes);
        Assert.Equal("image/jpeg", first.ContentType);
        Assert.Same(first, second);
        Assert.Equal(1, handler.Calls);
        Assert.EndsWith("&fife=w48", handler.LastUrl);
    }

    [Fact]
    public async Task GetThumbnailAsync_IgnoresAnswersThatAreNotSmallImages()
    {
        var html = new FakeHandler(HttpStatusCode.OK, "text/html", new byte[] { 1 });
        var huge = new FakeHandler(HttpStatusCode.OK, "image/png", new byte[CoverImageSource.MaxBytes + 1]);
        var missing = new FakeHandler(HttpStatusCode.NotFound, "image/png", new byte[] { 1 });

        foreach (var handler in new[] { html, huge, missing })
        {
            var source = new CoverImageSource(new HttpClient(handler), new MemoryCache(new MemoryCacheOptions()));
            Assert.Null(await source.GetThumbnailAsync(Google, null));
        }
    }

    private sealed class FakeHandler(HttpStatusCode status, string type, byte[] body) : HttpMessageHandler
    {
        public int Calls { get; private set; }
        public string? LastUrl { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Calls++;
            LastUrl = request.RequestUri!.ToString();
            var content = new ByteArrayContent(body);
            content.Headers.ContentType = new MediaTypeHeaderValue(type);
            return Task.FromResult(new HttpResponseMessage(status) { Content = content });
        }
    }
}
