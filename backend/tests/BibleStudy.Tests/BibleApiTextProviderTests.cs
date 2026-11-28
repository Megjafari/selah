using System.Net;
using BibleStudy.Infrastructure.Bible;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using NSubstitute;

namespace BibleStudy.Tests;

public class BibleApiTextProviderTests
{
    private const string BooksJson = """
        {"data":[{"id":"GEN","name":"Genesis"},{"id":"MAT","name":"Matthew"}]}
        """;

    private static (BibleApiTextProvider Provider, FakeHandler Handler) Create(
        HttpStatusCode status = HttpStatusCode.OK, string body = BooksJson)
    {
        var handler = new FakeHandler(status, body);
        var config = Substitute.For<IConfiguration>();
        config["BibleApi:ApiKey"].Returns("test-key");
        var provider = new BibleApiTextProvider(
            new HttpClient(handler), config, new MemoryCache(new MemoryCacheOptions()));
        return (provider, handler);
    }

    [Theory]
    [InlineData("../../bibles")]
    [InlineData("GEN/../..")]
    [InlineData("GEN?x=1")]
    [InlineData("gen")]
    [InlineData("")]
    public async Task GetChaptersAsync_RejectsInvalidBook_WithoutCallingApi(string book)
    {
        var (provider, handler) = Create();

        await Assert.ThrowsAsync<ArgumentException>(() => provider.GetChaptersAsync(book, "kjv"));
        Assert.Equal(0, handler.Calls);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(151)]
    public async Task GetChapterAsync_RejectsOutOfRangeChapter(int chapter)
    {
        var (provider, handler) = Create();

        await Assert.ThrowsAsync<ArgumentException>(() => provider.GetChapterAsync("GEN", chapter, "kjv"));
        Assert.Equal(0, handler.Calls);
    }

    [Theory]
    [InlineData("GEN")]
    [InlineData("1SA")]
    [InlineData("JHN")]
    public async Task GetChaptersAsync_AcceptsUsfmBookIds(string book)
    {
        var (provider, handler) = Create(body: """{"data":[{"number":"intro"},{"number":"1"}]}""");

        var chapters = await provider.GetChaptersAsync(book, "kjv");

        Assert.Equal([1], chapters);
        Assert.Equal(1, handler.Calls);
    }

    [Fact]
    public async Task GetBooksAsync_UnknownTranslation_Throws()
    {
        var (provider, handler) = Create();

        await Assert.ThrowsAsync<ArgumentException>(() => provider.GetBooksAsync("nope"));
        Assert.Equal(0, handler.Calls);
    }

    [Fact]
    public async Task GetBooksAsync_CachesResponse()
    {
        var (provider, handler) = Create();

        var first = await provider.GetBooksAsync("kjv");
        var second = await provider.GetBooksAsync("kjv");

        Assert.Equal(1, handler.Calls);
        Assert.Equal(first, second);
        Assert.Equal("NT", second.Last().Testament);
    }

    [Fact]
    public async Task GetBooksAsync_UpstreamFailure_ThrowsAndIsNotCached()
    {
        var (provider, handler) = Create(HttpStatusCode.Unauthorized, "");

        await Assert.ThrowsAsync<HttpRequestException>(() => provider.GetBooksAsync("kjv"));
        await Assert.ThrowsAsync<HttpRequestException>(() => provider.GetBooksAsync("kjv"));
        Assert.Equal(2, handler.Calls);
    }

    private sealed class FakeHandler(HttpStatusCode status, string body) : HttpMessageHandler
    {
        public int Calls { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Calls++;
            return Task.FromResult(new HttpResponseMessage(status) { Content = new StringContent(body) });
        }
    }
}
