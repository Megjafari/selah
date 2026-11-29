using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Application.Services;
using BibleStudy.Domain.Entities;
using NSubstitute;

namespace BibleStudy.Tests;

public class NoteServiceTests
{
    private readonly INoteRepository _repository;
    private readonly IBoardRepository _boards;
    private readonly ILibraryBookRepository _libraryBooks;
    private readonly ICurrentUser _currentUser;
    private readonly NoteService _service;
    private const int TestUserId = 1;

    public NoteServiceTests()
    {
        _repository = Substitute.For<INoteRepository>();
        _boards = Substitute.For<IBoardRepository>();
        _libraryBooks = Substitute.For<ILibraryBookRepository>();
        _currentUser = Substitute.For<ICurrentUser>();
        _currentUser.UserId.Returns(TestUserId);
        _repository.AddAsync(Arg.Any<Note>()).Returns(call => call.Arg<Note>());
        _boards.AddAsync(Arg.Any<Board>()).Returns(call =>
        {
            var board = call.Arg<Board>();
            board.Id = 100;
            return board;
        });
        _service = new NoteService(_repository, _boards, _libraryBooks, _currentUser);
    }

    private static Board UserBoard(int id, Workspace workspace = Workspace.Shared, string name = "Board")
        => new() { Id = id, UserId = TestUserId, Name = name, Workspace = workspace, Kind = BoardKind.Board };

    private static Board BookBoard(int id, string book)
        => new() { Id = id, UserId = TestUserId, Name = book, Workspace = Workspace.Bible, Kind = BoardKind.Book, BookRef = book };

    private static BoardNote Link(Board board, int noteId = 7)
        => new() { BoardId = board.Id, Board = board, NoteId = noteId };

    private static Note OwnedNote(int id = 7) => new()
    {
        Id = id,
        UserId = TestUserId,
        Content = "Old",
        Book = "JHN",
        Chapter = 3,
        StartVerse = 16,
        EndVerse = 16,
        Kind = NoteKind.Quote,
        Attribution = "Someone"
    };

    // ---- Create: content and Bible reference ----

    [Fact]
    public async Task CreateAsync_Throws_WhenContentIsEmpty()
    {
        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.CreateAsync(new CreateNoteDto("  ", "JHN", 3, 16, 16)));
    }

    [Theory]
    [InlineData("JHN", 0, 16, 16)]
    [InlineData("JHN", 151, 1, 1)]
    [InlineData("JHN", 3, 0, 0)]
    [InlineData("JHN", 3, 16, 10)]
    [InlineData("John", 3, 16, 16)]
    [InlineData("../x", 3, 16, 16)]
    public async Task CreateAsync_Throws_WhenBibleReferenceIsInvalid(string book, int chapter, int start, int end)
    {
        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.CreateAsync(new CreateNoteDto("A note", book, chapter, start, end)));
        await _repository.DidNotReceive().AddAsync(Arg.Any<Note>());
    }

    [Fact]
    public async Task CreateAsync_Throws_WhenBibleReferenceIsPartial()
    {
        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.CreateAsync(new CreateNoteDto("A note", Book: "JHN", Chapter: 3)));
    }

    [Fact]
    public async Task CreateAsync_BibleNote_KeepsReferenceAndDefaultsToReflection()
    {
        var result = await _service.CreateAsync(new CreateNoteDto("For God so loved the world", "JHN", 3, 16, 16));

        Assert.Equal(NoteKind.Reflection, result.Kind);
        Assert.Equal("JHN", result.Book);
        await _repository.Received(1).AddAsync(Arg.Is<Note>(n => n.UserId == TestUserId && n.Chapter == 3));
    }

    [Fact]
    public async Task CreateAsync_StandaloneNote_HasNoReference()
    {
        var result = await _service.CreateAsync(new CreateNoteDto("Just a thought"));

        Assert.Null(result.Book);
        Assert.Null(result.Chapter);
    }

    [Fact]
    public async Task CreateAsync_Quote_WithAttributionOnly_DoesNotNeedABook()
    {
        var result = await _service.CreateAsync(new CreateNoteDto(
            "Pain insists upon being attended to.", Kind: NoteKind.Quote,
            Attribution: "  C.S. Lewis, The Problem of Pain  "));

        Assert.Equal(NoteKind.Quote, result.Kind);
        Assert.Equal("C.S. Lewis, The Problem of Pain", result.Attribution);
        Assert.Null(result.Book);
    }

    [Fact]
    public async Task CreateAsync_Throws_WhenAttributionIsTooLong()
    {
        await Assert.ThrowsAsync<ArgumentException>(() => _service.CreateAsync(
            new CreateNoteDto("q", Kind: NoteKind.Quote, Attribution: new string('a', 301))));
    }

    // ---- Create: boards ----

    [Fact]
    public async Task CreateAsync_LinksOwnedBoards()
    {
        _boards.GetOwnedAsync(TestUserId, Arg.Any<IEnumerable<int>>()).Returns([UserBoard(4, name: "Grace")]);

        var result = await _service.CreateAsync(new CreateNoteDto("n", BoardIds: [4, 4]));

        Assert.Equal([new NoteBoardDto(4, "Grace")], result.Boards);
    }

    [Fact]
    public async Task CreateAsync_Throws_WhenABoardIsNotOwnedByCaller()
    {
        // Board 5 belongs to someone else, so only board 4 comes back.
        _boards.GetOwnedAsync(TestUserId, Arg.Any<IEnumerable<int>>()).Returns([UserBoard(4)]);

        var ex = await Assert.ThrowsAsync<ArgumentException>(
            () => _service.CreateAsync(new CreateNoteDto("n", BoardIds: [4, 5])));

        Assert.Equal("One or more boards were not found.", ex.Message);
        await _repository.DidNotReceive().AddAsync(Arg.Any<Note>());
    }

    // ---- Read ----

    [Fact]
    public async Task GetByIdAsync_ThrowsNotFound_WhenNoteDoesNotExist()
    {
        _repository.GetWithBoardsAsync(99).Returns((Note?)null);

        await Assert.ThrowsAsync<NotFoundException>(() => _service.GetByIdAsync(99));
    }

    [Fact]
    public async Task GetByIdAsync_ThrowsNotFound_WhenNoteBelongsToAnotherUser()
    {
        _repository.GetWithBoardsAsync(7).Returns(new Note { Id = 7, UserId = 999, Content = "x" });

        await Assert.ThrowsAsync<NotFoundException>(() => _service.GetByIdAsync(7));
    }

    [Fact]
    public async Task QueryAsync_Throws_WhenBookFilterIsInvalid()
    {
        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.QueryAsync(new NoteQuery(Book: "john")));
    }

    // ---- Update ----

    [Fact]
    public async Task UpdateAsync_OmittedKindAttributionAndBoards_AreKept()
    {
        // This is what the current frontend sends: content and reference only.
        var note = OwnedNote();
        note.BoardNotes.Add(Link(UserBoard(4, name: "Grace")));
        note.BoardNotes.Add(Link(BookBoard(50, "JHN")));
        _repository.GetWithBoardsAsync(7).Returns(note);

        await _service.UpdateAsync(7, new UpdateNoteDto("New", "JHN", 3, 16, 17));

        Assert.Equal("New", note.Content);
        Assert.Equal(17, note.EndVerse);
        Assert.Equal(NoteKind.Quote, note.Kind);
        Assert.Equal("Someone", note.Attribution);
        Assert.Equal([4, 50], note.BoardNotes.Select(bn => bn.BoardId).Order());
        Assert.NotNull(note.UpdatedAt);
        await _repository.Received(1).SaveChangesAsync();
    }

    [Fact]
    public async Task UpdateAsync_EmptyAttributionClearsIt_AndOmittedReferenceMakesNoteStandalone()
    {
        var note = OwnedNote();
        _repository.GetWithBoardsAsync(7).Returns(note);

        await _service.UpdateAsync(7, new UpdateNoteDto("New", Attribution: ""));

        Assert.Null(note.Attribution);
        Assert.Null(note.Book);
        Assert.Null(note.Chapter);
    }

    [Fact]
    public async Task UpdateAsync_BoardIds_ReplacesLinks()
    {
        var note = OwnedNote();
        note.BoardNotes.Add(Link(UserBoard(4)));
        note.BoardNotes.Add(Link(UserBoard(5)));
        note.BoardNotes.Add(Link(BookBoard(50, "JHN")));
        _repository.GetWithBoardsAsync(7).Returns(note);
        _boards.GetOwnedAsync(TestUserId, Arg.Any<IEnumerable<int>>()).Returns([UserBoard(5), UserBoard(6)]);
        _boards.GetBookBoardAsync(TestUserId, Workspace.Bible, "JHN").Returns(BookBoard(50, "JHN"));

        await _service.UpdateAsync(7, new UpdateNoteDto("c", "JHN", 3, 16, 16, BoardIds: [5, 6]));

        // The book board stays; only the user's own boards are replaced.
        Assert.Equal([5, 6, 50], note.BoardNotes.Select(bn => bn.BoardId).Order());
    }

    [Fact]
    public async Task UpdateAsync_EmptyBoardIds_RemovesAllLinks()
    {
        var note = OwnedNote();
        note.BoardNotes.Add(Link(UserBoard(4)));
        note.BoardNotes.Add(Link(BookBoard(50, "JHN")));
        _repository.GetWithBoardsAsync(7).Returns(note);

        // Made standalone and taken off all boards: leaves the book's canvas too.
        await _service.UpdateAsync(7, new UpdateNoteDto("c", BoardIds: []));

        Assert.Empty(note.BoardNotes);
    }

    [Fact]
    public async Task UpdateAsync_ThrowsNotFound_ForAnotherUsersNote()
    {
        _repository.GetWithBoardsAsync(7).Returns(new Note { Id = 7, UserId = 999, Content = "x" });

        await Assert.ThrowsAsync<NotFoundException>(
            () => _service.UpdateAsync(7, new UpdateNoteDto("c")));
        await _repository.DidNotReceive().SaveChangesAsync();
    }

    // ---- Workspaces and book boards ----

    [Fact]
    public async Task CreateAsync_BibleNote_GoesOnItsBooksCanvas_CreatingItWhenMissing()
    {
        var result = await _service.CreateAsync(new CreateNoteDto("Grace abounds", "ROM", 5, 20, 20));

        Assert.Equal(Workspace.Bible, result.Workspace);
        Assert.Empty(result.Boards); // book boards are not listed as the user's boards
        await _boards.Received(1).AddAsync(Arg.Is<Board>(b =>
            b.Kind == BoardKind.Book && b.BookRef == "ROM" && b.Workspace == Workspace.Bible));
        await _repository.Received(1).AddAsync(Arg.Is<Note>(n => n.BoardNotes.Any(bn => bn.BoardId == 100)));
    }

    [Fact]
    public async Task CreateAsync_BibleNote_ReusesExistingBookCanvas()
    {
        _boards.GetBookBoardAsync(TestUserId, Workspace.Bible, "ROM").Returns(BookBoard(50, "ROM"));

        await _service.CreateAsync(new CreateNoteDto("n", "ROM", 5, 1, 1));

        await _boards.DidNotReceive().AddAsync(Arg.Any<Board>());
        await _repository.Received(1).AddAsync(Arg.Is<Note>(n => n.BoardNotes.Single().BoardId == 50));
    }

    [Fact]
    public async Task CreateAsync_Throws_WhenLibraryNoteHasBibleReference()
    {
        await Assert.ThrowsAsync<ArgumentException>(() => _service.CreateAsync(
            new CreateNoteDto("n", "ROM", 5, 1, 1, Workspace: Workspace.Library)));
    }

    [Fact]
    public async Task CreateAsync_Throws_WhenLibraryNoteGoesOnBibleBoard()
    {
        _boards.GetOwnedAsync(TestUserId, Arg.Any<IEnumerable<int>>()).Returns([UserBoard(4, Workspace.Bible)]);

        await Assert.ThrowsAsync<ArgumentException>(() => _service.CreateAsync(
            new CreateNoteDto("n", Workspace: Workspace.Library, BoardIds: [4])));
        await _repository.DidNotReceive().AddAsync(Arg.Any<Note>());
    }

    [Fact]
    public async Task CreateAsync_SharedBoard_TakesNotesFromAnyWorkspace()
    {
        _boards.GetOwnedAsync(TestUserId, Arg.Any<IEnumerable<int>>()).Returns([UserBoard(4, Workspace.Shared, "Human Nature")]);

        var result = await _service.CreateAsync(new CreateNoteDto("n", Workspace: Workspace.Library, BoardIds: [4]));

        Assert.Equal(Workspace.Library, result.Workspace);
        Assert.Equal([new NoteBoardDto(4, "Human Nature")], result.Boards);
    }

    [Fact]
    public async Task CreateAsync_Throws_WhenABookCanvasIsPickedByHand()
    {
        _boards.GetOwnedAsync(TestUserId, Arg.Any<IEnumerable<int>>()).Returns([BookBoard(50, "ROM")]);

        await Assert.ThrowsAsync<ArgumentException>(() => _service.CreateAsync(new CreateNoteDto("n", BoardIds: [50])));
    }

    [Fact]
    public async Task UpdateAsync_MovingToAnotherBook_MovesTheNoteBetweenBookCanvases()
    {
        var note = OwnedNote();
        note.BoardNotes.Add(Link(BookBoard(50, "JHN")));
        _repository.GetWithBoardsAsync(7).Returns(note);
        _boards.GetBookBoardAsync(TestUserId, Workspace.Bible, "ROM").Returns(BookBoard(60, "ROM"));

        await _service.UpdateAsync(7, new UpdateNoteDto("c", "ROM", 5, 1, 1));

        Assert.Equal([60], note.BoardNotes.Select(bn => bn.BoardId));
    }

    [Fact]
    public async Task UpdateAsync_Throws_WhenAddingBibleReferenceToSharedNote()
    {
        var note = OwnedNote();
        note.Workspace = Workspace.Shared;
        note.Book = null;
        _repository.GetWithBoardsAsync(7).Returns(note);

        await Assert.ThrowsAsync<ArgumentException>(() => _service.UpdateAsync(7, new UpdateNoteDto("c", "ROM", 5, 1, 1)));
        await _repository.DidNotReceive().SaveChangesAsync();
    }

    // ---- Library book source ----

    private LibraryBook OwnedLibraryBook(int id = 5, string title = "Mere Christianity")
    {
        var book = new LibraryBook { Id = id, UserId = TestUserId, Title = title };
        _libraryBooks.GetByIdAsync(id).Returns(book);
        return book;
    }

    private static Board LibraryBoard(int id, int libraryBookId)
        => new() { Id = id, UserId = TestUserId, Name = "Book", Workspace = Workspace.Library, Kind = BoardKind.Book, LibraryBookId = libraryBookId };

    [Fact]
    public async Task CreateAsync_WithLibraryBook_DefaultsToLibraryAndLinksBookCanvas()
    {
        OwnedLibraryBook();

        var result = await _service.CreateAsync(new CreateNoteDto("Pride", LibraryBookId: 5, Location: " p. 42 "));

        Assert.Equal(Workspace.Library, result.Workspace);
        Assert.Equal(5, result.LibraryBookId);
        Assert.Equal("Mere Christianity", result.LibraryBookTitle);
        Assert.Equal("p. 42", result.Location);
        Assert.Empty(result.Boards);
        await _boards.Received(1).AddAsync(Arg.Is<Board>(b =>
            b.Kind == BoardKind.Book && b.Workspace == Workspace.Library && b.LibraryBookId == 5 && b.BookRef == null));
        await _repository.Received(1).AddAsync(Arg.Is<Note>(n => n.BoardNotes.Count == 1));
    }

    [Fact]
    public async Task CreateAsync_WithLibraryBook_ReusesExistingCanvas()
    {
        OwnedLibraryBook();
        _boards.GetLibraryBookBoardAsync(5).Returns(LibraryBoard(40, 5));

        await _service.CreateAsync(new CreateNoteDto("Pride", LibraryBookId: 5));

        await _boards.DidNotReceive().AddAsync(Arg.Any<Board>());
        await _repository.Received(1).AddAsync(Arg.Is<Note>(n => n.BoardNotes.Single().BoardId == 40));
    }

    [Fact]
    public async Task CreateAsync_Throws_WhenLibraryBookBelongsToSomeoneElse()
    {
        _libraryBooks.GetByIdAsync(5).Returns(new LibraryBook { Id = 5, UserId = 2, Title = "Other" });

        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.CreateAsync(new CreateNoteDto("x", LibraryBookId: 5)));
        await _repository.DidNotReceive().AddAsync(Arg.Any<Note>());
    }

    [Fact]
    public async Task CreateAsync_Throws_WhenNoteHasBothBibleReferenceAndLibraryBook()
    {
        OwnedLibraryBook();

        await Assert.ThrowsAsync<ArgumentException>(() => _service.CreateAsync(
            new CreateNoteDto("x", "JHN", 3, 16, 16, LibraryBookId: 5)));
    }

    [Theory]
    [InlineData(Workspace.Bible)]
    [InlineData(Workspace.Shared)]
    public async Task CreateAsync_Throws_WhenLibraryBookIsOutsideLibraryWorkspace(Workspace workspace)
    {
        OwnedLibraryBook();

        await Assert.ThrowsAsync<ArgumentException>(() => _service.CreateAsync(
            new CreateNoteDto("x", Workspace: workspace, LibraryBookId: 5)));
    }

    [Fact]
    public async Task CreateAsync_Throws_WhenLocationHasNoLibraryBook()
    {
        await Assert.ThrowsAsync<ArgumentException>(() => _service.CreateAsync(
            new CreateNoteDto("x", Workspace: Workspace.Library, Location: "p. 1")));
    }

    [Fact]
    public async Task CreateAsync_Throws_WhenLocationIsTooLong()
    {
        OwnedLibraryBook();

        await Assert.ThrowsAsync<ArgumentException>(() => _service.CreateAsync(
            new CreateNoteDto("x", LibraryBookId: 5, Location: new string('a', 101))));
    }

    [Fact]
    public async Task UpdateAsync_MovesNoteBetweenLibraryBookCanvases()
    {
        OwnedLibraryBook(5);
        OwnedLibraryBook(6, "The Great Divorce");
        var oldBoard = LibraryBoard(40, 5);
        var newBoard = LibraryBoard(41, 6);
        _boards.GetLibraryBookBoardAsync(6).Returns(newBoard);
        var note = new Note { Id = 7, UserId = TestUserId, Content = "x", Workspace = Workspace.Library, LibraryBookId = 5 };
        note.BoardNotes.Add(Link(oldBoard));
        _repository.GetWithBoardsAsync(7).Returns(note);

        await _service.UpdateAsync(7, new UpdateNoteDto("y", LibraryBookId: 6, Location: "ch. 2"));

        Assert.Equal(6, note.LibraryBookId);
        Assert.Equal("ch. 2", note.Location);
        Assert.Equal([41], note.BoardNotes.Select(bn => bn.BoardId));
    }

    [Fact]
    public async Task UpdateAsync_RemovingLibraryBook_TakesNoteOffItsCanvas()
    {
        OwnedLibraryBook(5);
        var userBoard = UserBoard(3, Workspace.Library);
        var note = new Note { Id = 7, UserId = TestUserId, Content = "x", Workspace = Workspace.Library, LibraryBookId = 5, Location = "p. 1" };
        note.BoardNotes.Add(Link(LibraryBoard(40, 5)));
        note.BoardNotes.Add(Link(userBoard));
        _repository.GetWithBoardsAsync(7).Returns(note);

        await _service.UpdateAsync(7, new UpdateNoteDto("y"));

        Assert.Null(note.LibraryBookId);
        Assert.Null(note.Location);
        Assert.Equal([3], note.BoardNotes.Select(bn => bn.BoardId));
    }

    [Fact]
    public async Task UpdateAsync_Throws_WhenBibleNoteGetsLibraryBook()
    {
        OwnedLibraryBook();
        _repository.GetWithBoardsAsync(7).Returns(OwnedNote());

        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.UpdateAsync(7, new UpdateNoteDto("y", LibraryBookId: 5)));
    }
}
