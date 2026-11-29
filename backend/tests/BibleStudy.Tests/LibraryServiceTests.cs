using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Application.Services;
using BibleStudy.Domain.Entities;
using NSubstitute;

namespace BibleStudy.Tests;

public class LibraryServiceTests
{
    private readonly ILibraryBookRepository _repository;
    private readonly IBoardRepository _boards;
    private readonly IBookSearchProvider _search;
    private readonly LibraryService _service;
    private const int TestUserId = 1;

    public LibraryServiceTests()
    {
        _repository = Substitute.For<ILibraryBookRepository>();
        _boards = Substitute.For<IBoardRepository>();
        _search = Substitute.For<IBookSearchProvider>();
        var currentUser = Substitute.For<ICurrentUser>();
        currentUser.UserId.Returns(TestUserId);
        _repository.AddAsync(Arg.Any<LibraryBook>()).Returns(call => call.Arg<LibraryBook>());
        _boards.AddAsync(Arg.Any<Board>()).Returns(call =>
        {
            var board = call.Arg<Board>();
            board.Id = 100;
            return board;
        });
        _service = new LibraryService(_repository, _boards, _search, currentUser);
    }

    private LibraryBook OwnedBook(int id = 5, ReadingStatus status = ReadingStatus.WantToRead)
    {
        var book = new LibraryBook { Id = id, UserId = TestUserId, Title = "Mere Christianity", Status = status };
        _repository.GetByIdAsync(id).Returns(book);
        return book;
    }

    // ---- Search ----

    [Theory]
    [InlineData("")]
    [InlineData(" a ")]
    public async Task SearchAsync_Throws_WhenQueryIsTooShort(string query)
    {
        await Assert.ThrowsAsync<ArgumentException>(() => _service.SearchAsync(query));
        await _search.DidNotReceive().SearchAsync(Arg.Any<string>());
    }

    [Fact]
    public async Task SearchAsync_Throws_WhenQueryIsTooLong()
    {
        await Assert.ThrowsAsync<ArgumentException>(() => _service.SearchAsync(new string('a', 201)));
    }

    [Fact]
    public async Task SearchAsync_PassesTrimmedQuery()
    {
        await _service.SearchAsync("  mere christianity ");

        await _search.Received(1).SearchAsync("mere christianity");
    }

    // ---- Create ----

    [Fact]
    public async Task CreateAsync_TrimsAndDefaultsToWantToRead()
    {
        var result = await _service.CreateAsync(new CreateLibraryBookDto(
            "  Mere Christianity ", " C.S. Lewis ", "OL1W", CoverId: 12, FirstPublishYear: 1952));

        Assert.Equal("Mere Christianity", result.Title);
        Assert.Equal("C.S. Lewis", result.Authors);
        Assert.Equal(ReadingStatus.WantToRead, result.Status);
        Assert.Null(result.FinishedAt);
        await _repository.Received(1).AddAsync(Arg.Is<LibraryBook>(b => b.UserId == TestUserId && b.OpenLibraryKey == "OL1W"));
    }

    [Fact]
    public async Task CreateAsync_AllowsBooksWithoutOpenLibraryKey()
    {
        var result = await _service.CreateAsync(new CreateLibraryBookDto("Handwritten journal", OpenLibraryKey: " "));

        Assert.Null(result.OpenLibraryKey);
    }

    [Fact]
    public async Task CreateAsync_SetsFinishedAt_WhenAddedAsFinished()
    {
        var result = await _service.CreateAsync(new CreateLibraryBookDto("Book", Status: ReadingStatus.Finished));

        Assert.NotNull(result.FinishedAt);
    }

    [Theory]
    [InlineData("OL1M")]
    [InlineData("/works/OL1W")]
    [InlineData("OL1W/../x")]
    [InlineData("ol1w")]
    public async Task CreateAsync_Throws_WhenOpenLibraryKeyIsInvalid(string key)
    {
        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.CreateAsync(new CreateLibraryBookDto("Book", OpenLibraryKey: key)));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(6)]
    public async Task CreateAsync_Throws_WhenRatingIsOutOfRange(int rating)
    {
        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.CreateAsync(new CreateLibraryBookDto("Book", Rating: rating)));
    }

    [Fact]
    public async Task CreateAsync_Throws_WhenTitleIsEmpty()
    {
        await Assert.ThrowsAsync<ArgumentException>(() => _service.CreateAsync(new CreateLibraryBookDto("  ")));
    }

    [Fact]
    public async Task CreateAsync_ThrowsConflict_WhenBookIsAlreadyInLibrary()
    {
        _repository.OpenLibraryKeyExistsAsync(TestUserId, "OL1W").Returns(true);

        await Assert.ThrowsAsync<ConflictException>(
            () => _service.CreateAsync(new CreateLibraryBookDto("Book", OpenLibraryKey: "OL1W")));
        await _repository.DidNotReceive().AddAsync(Arg.Any<LibraryBook>());
    }

    // ---- Update ----

    [Fact]
    public async Task UpdateAsync_SetsFinishedAt_OnlyWhenBecomingFinished()
    {
        var book = OwnedBook(status: ReadingStatus.Reading);

        await _service.UpdateAsync(5, new UpdateLibraryBookDto("Mere Christianity", null, ReadingStatus.Finished, 5));
        var finishedAt = book.FinishedAt;
        Assert.NotNull(finishedAt);
        Assert.Equal(5, book.Rating);

        await _service.UpdateAsync(5, new UpdateLibraryBookDto("Mere Christianity", null, ReadingStatus.Finished, 4));
        Assert.Equal(finishedAt, book.FinishedAt);

        await _service.UpdateAsync(5, new UpdateLibraryBookDto("Mere Christianity", null, ReadingStatus.Reading, null));
        Assert.Null(book.FinishedAt);
        Assert.Null(book.Rating);
    }

    [Fact]
    public async Task UpdateAsync_RenamesTheBooksCanvas()
    {
        OwnedBook();
        var board = new Board { Id = 40, UserId = TestUserId, Kind = BoardKind.Book, LibraryBookId = 5, Name = "Mere Christianity" };
        _boards.GetLibraryBookBoardAsync(5).Returns(board);

        await _service.UpdateAsync(5, new UpdateLibraryBookDto("Mere Christianity (2nd ed.)", null, ReadingStatus.Reading, null));

        Assert.Equal("Mere Christianity (2nd ed.)", board.Name);
        await _boards.Received(1).UpdateAsync(board);
    }

    [Fact]
    public async Task UpdateAsync_Throws_WhenBookBelongsToSomeoneElse()
    {
        _repository.GetByIdAsync(5).Returns(new LibraryBook { Id = 5, UserId = 2, Title = "x" });

        await Assert.ThrowsAsync<NotFoundException>(
            () => _service.UpdateAsync(5, new UpdateLibraryBookDto("x", null, ReadingStatus.Reading, null)));
    }

    [Fact]
    public async Task UpdateAsync_Throws_WhenStatusIsUnknown()
    {
        OwnedBook();

        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.UpdateAsync(5, new UpdateLibraryBookDto("x", null, (ReadingStatus)42, null)));
    }

    // ---- Delete and canvas ----

    [Fact]
    public async Task DeleteAsync_RemovesBookWithItsCanvas()
    {
        var book = OwnedBook();

        await _service.DeleteAsync(5);

        await _repository.Received(1).DeleteWithCanvasAsync(book);
    }

    [Fact]
    public async Task DeleteAsync_Throws_WhenBookBelongsToSomeoneElse()
    {
        _repository.GetByIdAsync(5).Returns(new LibraryBook { Id = 5, UserId = 2, Title = "x" });

        await Assert.ThrowsAsync<NotFoundException>(() => _service.DeleteAsync(5));
        await _repository.DidNotReceive().DeleteWithCanvasAsync(Arg.Any<LibraryBook>());
    }

    [Fact]
    public async Task GetBookBoardAsync_CreatesLibraryCanvasOnFirstVisit()
    {
        OwnedBook();

        await _service.GetBookBoardAsync(5);

        await _boards.Received(1).AddAsync(Arg.Is<Board>(b =>
            b.Kind == BoardKind.Book && b.Workspace == Workspace.Library && b.LibraryBookId == 5
            && b.BookRef == null && b.Name == "Mere Christianity" && b.UserId == TestUserId));
        await _boards.Received(1).GetDtoAsync(100);
    }

    [Fact]
    public async Task GetBookBoardAsync_ReturnsExistingCanvas()
    {
        OwnedBook();
        _boards.GetLibraryBookBoardAsync(5).Returns(new Board { Id = 40, Kind = BoardKind.Book, LibraryBookId = 5 });

        await _service.GetBookBoardAsync(5);

        await _boards.DidNotReceive().AddAsync(Arg.Any<Board>());
        await _boards.Received(1).GetDtoAsync(40);
    }
}
