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
    private readonly ICurrentUser _currentUser;
    private readonly NoteService _service;
    private const int TestUserId = 1;

    public NoteServiceTests()
    {
        _repository = Substitute.For<INoteRepository>();
        _boards = Substitute.For<IBoardRepository>();
        _currentUser = Substitute.For<ICurrentUser>();
        _currentUser.UserId.Returns(TestUserId);
        _repository.AddAsync(Arg.Any<Note>()).Returns(call => call.Arg<Note>());
        _service = new NoteService(_repository, _boards, _currentUser);
    }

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
        var board = new Board { Id = 4, Name = "Grace", UserId = TestUserId };
        _boards.GetOwnedAsync(TestUserId, Arg.Any<IEnumerable<int>>()).Returns([board]);

        var result = await _service.CreateAsync(new CreateNoteDto("n", BoardIds: [4, 4]));

        Assert.Equal([new NoteBoardDto(4, "Grace")], result.Boards);
    }

    [Fact]
    public async Task CreateAsync_Throws_WhenABoardIsNotOwnedByCaller()
    {
        // Board 5 belongs to someone else, so only board 4 comes back.
        var board = new Board { Id = 4, Name = "Grace", UserId = TestUserId };
        _boards.GetOwnedAsync(TestUserId, Arg.Any<IEnumerable<int>>()).Returns([board]);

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
        note.BoardNotes.Add(new BoardNote { BoardId = 4, Board = new Board { Id = 4, Name = "Grace" } });
        _repository.GetWithBoardsAsync(7).Returns(note);

        await _service.UpdateAsync(7, new UpdateNoteDto("New", "JHN", 3, 16, 17));

        Assert.Equal("New", note.Content);
        Assert.Equal(17, note.EndVerse);
        Assert.Equal(NoteKind.Quote, note.Kind);
        Assert.Equal("Someone", note.Attribution);
        Assert.Single(note.BoardNotes);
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
        note.BoardNotes.Add(new BoardNote { BoardId = 4, NoteId = 7 });
        note.BoardNotes.Add(new BoardNote { BoardId = 5, NoteId = 7 });
        _repository.GetWithBoardsAsync(7).Returns(note);
        _boards.GetOwnedAsync(TestUserId, Arg.Any<IEnumerable<int>>())
            .Returns([new Board { Id = 5, UserId = TestUserId }, new Board { Id = 6, UserId = TestUserId }]);

        await _service.UpdateAsync(7, new UpdateNoteDto("c", BoardIds: [5, 6]));

        Assert.Equal([5, 6], note.BoardNotes.Select(bn => bn.BoardId).Order());
    }

    [Fact]
    public async Task UpdateAsync_EmptyBoardIds_RemovesAllLinks()
    {
        var note = OwnedNote();
        note.BoardNotes.Add(new BoardNote { BoardId = 4, NoteId = 7 });
        _repository.GetWithBoardsAsync(7).Returns(note);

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
}
