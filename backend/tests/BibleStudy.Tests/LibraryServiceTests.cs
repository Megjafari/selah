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
    private readonly IUserRepository _users;
    private readonly User _user = new() { Id = TestUserId, Username = "reader" };
    private readonly LibraryService _service;
    private const int TestUserId = 1;

    public LibraryServiceTests()
    {
        _repository = Substitute.For<ILibraryBookRepository>();
        _boards = Substitute.For<IBoardRepository>();
        _search = Substitute.For<IBookSearchProvider>();
        _users = Substitute.For<IUserRepository>();
        _users.GetByIdAsync(TestUserId).Returns(_user);
        _repository.GetOwnedKeysAsync(TestUserId).Returns(new OwnedBookKeys(
            new HashSet<string>(), new HashSet<string>(), new HashSet<string>()));
        var currentUser = Substitute.For<ICurrentUser>();
        currentUser.UserId.Returns(TestUserId);
        _repository.AddAsync(Arg.Any<LibraryBook>()).Returns(call => call.Arg<LibraryBook>());
        _boards.AddAsync(Arg.Any<Board>()).Returns(call =>
        {
            var board = call.Arg<Board>();
            board.Id = 100;
            return board;
        });
        _service = new LibraryService(_repository, _boards, _search, _users, currentUser);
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
    [InlineData(5.5)]
    [InlineData(6)]
    [InlineData(3.25)]
    public async Task CreateAsync_Throws_WhenRatingIsNotAHalfStar(double rating)
    {
        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.CreateAsync(new CreateLibraryBookDto("Book", Rating: (decimal)rating)));
    }

    [Theory]
    [InlineData(0.5)]
    [InlineData(3.5)]
    [InlineData(5)]
    public async Task CreateAsync_AcceptsHalfStars(double rating)
    {
        var created = await _service.CreateAsync(new CreateLibraryBookDto("Book", Rating: (decimal)rating));

        Assert.Equal((decimal)rating, created.Rating);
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

        await _service.UpdateAsync(5, new UpdateLibraryBookDto("Mere Christianity", null, ReadingStatus.Finished, 4.5m));
        Assert.Equal(4.5m, book.Rating);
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

    [Fact]
    public async Task UpdateAsync_ClearsShelfPosition_OnlyWhenMovingToAnotherShelf()
    {
        var book = OwnedBook(status: ReadingStatus.Reading);
        book.ShelfPosition = 3;

        await _service.UpdateAsync(5, new UpdateLibraryBookDto("Mere Christianity", null, ReadingStatus.Reading, 4));
        Assert.Equal(3, book.ShelfPosition);

        await _service.UpdateAsync(5, new UpdateLibraryBookDto("Mere Christianity", null, ReadingStatus.Finished, 4));
        Assert.Null(book.ShelfPosition);
    }

    // ---- Shelf order ----

    [Fact]
    public async Task ReorderShelfAsync_PlacesTheBooksInTheOrderGiven()
    {
        var a = new LibraryBook { Id = 1, UserId = TestUserId, Status = ReadingStatus.Finished };
        var b = new LibraryBook { Id = 2, UserId = TestUserId, Status = ReadingStatus.Finished };
        var c = new LibraryBook { Id = 3, UserId = TestUserId, Status = ReadingStatus.Finished, ShelfPosition = 0 };
        _repository.GetOnShelfAsync(TestUserId, ReadingStatus.Finished).Returns([a, b, c]);

        // 99 is not on the shelf (moved meanwhile, or someone else's): skipped.
        await _service.ReorderShelfAsync(new ShelfOrderDto(ReadingStatus.Finished, [2, 99, 1]));

        Assert.Equal(0, b.ShelfPosition);
        Assert.Equal(2, a.ShelfPosition);
        // Left out of the list: back to the default place.
        Assert.Null(c.ShelfPosition);
        await _repository.Received(1).SaveAsync();
    }

    [Fact]
    public async Task ReorderShelfAsync_Throws_OnARepeatedBookOrUnknownShelf()
    {
        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.ReorderShelfAsync(new ShelfOrderDto(ReadingStatus.Reading, [1, 1])));
        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.ReorderShelfAsync(new ShelfOrderDto((ReadingStatus)42, [1])));
        await _repository.DidNotReceive().SaveAsync();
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

    // ---- Google Books fields ----

    [Fact]
    public async Task CreateAsync_SavesGoogleBooksEdition()
    {
        var dto = await _service.CreateAsync(new CreateLibraryBookDto(
            "Crime and Punishment", "Fyodor Dostoevsky",
            GoogleBooksId: "SNh4DwAAQBAJ",
            CoverUrl: "https://books.google.com/books/content?id=SNh4DwAAQBAJ&img=1&zoom=1",
            Publisher: "Penguin Classics",
            Description: "A young man commits a murder.",
            Categories: "Fiction"));

        Assert.Equal("SNh4DwAAQBAJ", dto.GoogleBooksId);
        Assert.Equal("Penguin Classics", dto.Publisher);
        Assert.Equal("A young man commits a murder.", dto.Description);
    }

    [Theory]
    [InlineData("http://books.google.com/books/content?id=x")]
    [InlineData("https://evil.example.com/cover.jpg")]
    [InlineData("javascript:alert(1)")]
    public async Task CreateAsync_RejectsCoversFromElsewhere(string url)
    {
        await Assert.ThrowsAsync<ArgumentException>(() =>
            _service.CreateAsync(new CreateLibraryBookDto("A book", CoverUrl: url)));
    }

    [Fact]
    public async Task CreateAsync_Throws_WhenEditionAlreadyInLibrary()
    {
        _repository.GoogleBooksIdExistsAsync(TestUserId, "SNh4DwAAQBAJ").Returns(true);

        await Assert.ThrowsAsync<ConflictException>(() =>
            _service.CreateAsync(new CreateLibraryBookDto("Crime and Punishment", GoogleBooksId: "SNh4DwAAQBAJ")));
    }

    [Fact]
    public async Task LoadDetailsAsync_FillsMissingDescriptionOnce()
    {
        var book = OwnedBook();
        book.Authors = "C.S. Lewis";
        _repository.GetDtoAsync(book.Id).Returns((LibraryBookDto?)null);
        _search.FindDetailsAsync("Mere Christianity", "C.S. Lewis")
            .Returns(new BookDetails("On the common ground of Christians.", "HarperOne", "Religion", null));

        await _service.LoadDetailsAsync(book.Id);
        await _service.LoadDetailsAsync(book.Id);

        Assert.Equal("On the common ground of Christians.", book.Description);
        Assert.Equal("HarperOne", book.Publisher);
        Assert.NotNull(book.DetailsCheckedAt);
        await _search.Received(1).FindDetailsAsync(Arg.Any<string>(), Arg.Any<string?>());
    }

    [Fact]
    public async Task LoadDetailsAsync_WaitsBeforeTryingAgain_WhenNothingWasFound()
    {
        var book = OwnedBook();
        book.DetailsCheckedAt = DateTime.UtcNow.AddDays(-1);

        await _service.LoadDetailsAsync(book.Id);

        await _search.DidNotReceive().FindDetailsAsync(Arg.Any<string>(), Arg.Any<string?>());
    }

    // ---- Discover ----

    [Fact]
    public async Task SetDiscoverCategoriesAsync_SavesKnownCategories()
    {
        var result = await _service.SetDiscoverCategoriesAsync(new SetDiscoverCategoriesDto(["theology", "classics", "theology"]));

        Assert.Equal(["theology", "classics"], _user.DiscoverCategories);
        Assert.Equal(["theology", "classics"], result.Chosen);
        Assert.Contains(result.All, c => c.Id == "prayer" && c.Group == DiscoverCategories.Faith);
        await _users.Received(1).UpdateAsync(_user);
    }

    [Fact]
    public async Task SetDiscoverCategoriesAsync_RejectsUnknownCategory()
    {
        await Assert.ThrowsAsync<ArgumentException>(() =>
            _service.SetDiscoverCategoriesAsync(new SetDiscoverCategoriesDto(["theology", "cooking-with-cats"])));
        await _users.DidNotReceive().UpdateAsync(Arg.Any<User>());
    }

    [Fact]
    public async Task DiscoverAsync_LeavesOutBooksAlreadyInLibrary()
    {
        _repository.GetOwnedKeysAsync(TestUserId).Returns(new OwnedBookKeys(
            new HashSet<string> { "owned1" }, new HashSet<string>(), new HashSet<string> { "mere christianity" }));
        _search.BrowseAsync(Arg.Is<DiscoverCategory>(c => c.Id == "theology")).Returns(
        [
            new BookSearchResultDto("owned1", "Knowing God", ["J.I. Packer"], 1973, null, null, GoogleBooksId: "owned1"),
            new BookSearchResultDto("other1", "Mere Christianity: Anniversary Edition", ["C.S. Lewis"], 1952, null, null, GoogleBooksId: "other1"),
            new BookSearchResultDto("new1", "The Cost of Discipleship", ["Dietrich Bonhoeffer"], 1937, null, null, GoogleBooksId: "new1"),
        ]);

        var books = await _service.DiscoverAsync("theology");

        Assert.Equal(["new1"], books.Select(b => b.Key));
    }

    private static BookSearchResultDto Result(string id, string title, string author = "C.S. Lewis")
        => new(id, title, [author], null, null, null, GoogleBooksId: id);

    [Fact]
    public async Task SimilarAsync_TakesTurnsBetweenTheAuthorAndTheBooksOwnTheme()
    {
        var book = OwnedBook();
        book.Authors = "C.S. Lewis, Someone Else";
        book.GoogleBooksId = "mere1";
        _repository.GetOwnedKeysAsync(TestUserId).Returns(new OwnedBookKeys(
            new HashSet<string> { "owned1" }, new HashSet<string>(), new HashSet<string> { "the screwtape letters" }));
        _search.ByAuthorAsync("C.S. Lewis", book.Title).Returns(
        [
            Result("owned1", "Miracles"),
            Result("gd1", "The Great Divorce"),
            Result("sl1", "Screwtape Letters by C.S. Lewis"),
            Result("fl1", "The Four Loves"),
        ]);
        _search.SameThemeAsync("mere1", book.Title).Returns(
        [
            Result("rg1", "The Reason for God", "Timothy Keller"),
            Result("gd2", "The Great Divorce (Deluxe)"),
            Result("or1", "Orthodoxy", "G.K. Chesterton"),
        ]);

        var books = await _service.SimilarAsync(book.Id);

        Assert.Equal(["rg1", "gd1", "or1", "fl1"], books.Select(b => b.Key));
        await _search.DidNotReceive().BrowseAsync(Arg.Any<DiscoverCategory>());
    }

    [Fact]
    public async Task SimilarAsync_FallsBackToACategoryTheUserFollows_FromAPointPerBook()
    {
        var book = OwnedBook();
        book.Authors = "C.S. Lewis";
        book.Categories = "Religion";
        _user.DiscoverCategories = ["fantasy", "prayer"];
        _repository.GetOwnedKeysAsync(TestUserId).Returns(new OwnedBookKeys(
            new HashSet<string>(), new HashSet<string>(), new HashSet<string>()));
        _search.ByAuthorAsync("C.S. Lewis", book.Title).Returns([Result("gd1", "The Great Divorce")]);
        // "Religion" matches every faith category; the user follows Prayer.
        // Book 5 of three books starts at the third.
        _search.BrowseAsync(Arg.Is<DiscoverCategory>(c => c.Id == "prayer")).Returns(
            [Result("p1", "Prayer", "Timothy Keller"), Result("p2", "Praying", "J.I. Packer"), Result("p3", "With Christ in the School of Prayer", "Andrew Murray")]);

        var books = await _service.SimilarAsync(book.Id);

        Assert.Equal(["gd1", "p3", "p1", "p2"], books.Select(b => b.Key));
    }

    [Fact]
    public async Task SimilarAsync_UsesOnlyTheAuthor_WhenNoCategoryMatches()
    {
        var book = OwnedBook();
        book.Authors = "C.S. Lewis";
        book.Categories = "Brothers";
        _repository.GetOwnedKeysAsync(TestUserId).Returns(new OwnedBookKeys(
            new HashSet<string>(), new HashSet<string>(), new HashSet<string>()));
        _search.ByAuthorAsync("C.S. Lewis", book.Title).Returns(
            [new BookSearchResultDto("gd1", "The Great Divorce", ["C.S. Lewis"], 1945, null, null, GoogleBooksId: "gd1")]);

        var books = await _service.SimilarAsync(book.Id);

        Assert.Equal(["gd1"], books.Select(b => b.Key));
        await _search.DidNotReceive().BrowseAsync(Arg.Any<DiscoverCategory>());
    }

    [Theory]
    [InlineData("Les Misérables: A Novel", "miserables")]
    [InlineData("LES MISERABLES PAR VICTOR HUGO", "miserables")]
    [InlineData("The Hobbit, Or, There and Back Again (Deluxe)", "hobbit")]
    [InlineData("Crime and Punishment by Fyodor Dostoevsky", "crime and punishment")]
    [InlineData("Notes from the Underground", "notes from underground")]
    [InlineData("The Lion, the Witch and the Wardrobe", "lion witch and wardrobe")]
    public void WorkKey_IsTheSameForEveryEdition(string title, string key)
    {
        Assert.Equal(key, LibraryService.WorkKey(title));
    }

    [Fact]
    public void DiscoverCategories_Matching_UsesTheTopLevelOfEachCategory()
    {
        Assert.Contains(DiscoverCategories.Matching("Fiction"), c => c.Id == "classics");
        Assert.Contains(DiscoverCategories.Matching("History, Philosophy"), c => c.Id == "philosophy");
        Assert.All(DiscoverCategories.Matching("Religion / Christian Life"), c => Assert.Equal(DiscoverCategories.Faith, c.Group));
        Assert.Empty(DiscoverCategories.Matching(null));
    }

    [Fact]
    public async Task SimilarAsync_Throws_ForSomeoneElsesBook()
    {
        _repository.GetByIdAsync(5).Returns(new LibraryBook { Id = 5, UserId = 2, Title = "x" });

        await Assert.ThrowsAsync<NotFoundException>(() => _service.SimilarAsync(5));
    }

    [Fact]
    public async Task DiscoverAsync_Throws_ForUnknownCategory()
    {
        await Assert.ThrowsAsync<NotFoundException>(() => _service.DiscoverAsync("nope"));
    }

    [Fact]
    public async Task DiscoverAllAsync_PassesFiltersOnAndFiltersByYear()
    {
        _search.BrowseAllAsync(Arg.Any<DiscoverCategory>(), Arg.Any<BrowseQuery>()).Returns(new DiscoverPageDto(
        [
            new BookSearchResultDto("a1", "Old", ["A"], 1890, null, null, GoogleBooksId: "a1"),
            new BookSearchResultDto("b1", "Middle", ["B"], 1950, null, null, GoogleBooksId: "b1"),
            new BookSearchResultDto("c1", "No year", ["C"], null, null, null, GoogleBooksId: "c1"),
        ], HasMore: true));

        var page = await _service.DiscoverAllAsync("classics", 2, " Penguin ", 1900, 2000, newest: true);

        Assert.Equal(["b1"], page.Books.Select(b => b.Key));
        Assert.True(page.HasMore);
        await _search.Received(1).BrowseAllAsync(
            Arg.Is<DiscoverCategory>(c => c.Id == "classics"), new BrowseQuery(2, "Penguin", true));
    }

    [Theory]
    [InlineData(-1, null, null)]
    [InlineData(0, 2000, 1900)]
    [InlineData(0, -5, null)]
    public async Task DiscoverAllAsync_RejectsBadFilters(int page, int? from, int? to)
    {
        await Assert.ThrowsAsync<ArgumentException>(() =>
            _service.DiscoverAllAsync("classics", page, null, from, to, newest: false));
    }
}
