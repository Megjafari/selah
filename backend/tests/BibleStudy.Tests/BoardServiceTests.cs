using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Application.Services;
using BibleStudy.Domain.Entities;
using NSubstitute;

namespace BibleStudy.Tests;

public class BoardServiceTests
{
    private readonly IBoardRepository _repository;
    private readonly INoteRepository _notes;
    private readonly ICurrentUser _currentUser;
    private readonly BoardService _service;
    private const int TestUserId = 1;

    public BoardServiceTests()
    {
        _repository = Substitute.For<IBoardRepository>();
        _notes = Substitute.For<INoteRepository>();
        _currentUser = Substitute.For<ICurrentUser>();
        _currentUser.UserId.Returns(TestUserId);
        _repository.AddAsync(Arg.Any<Board>()).Returns(call => call.Arg<Board>());
        _service = new BoardService(_repository, _notes, _currentUser);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task CreateAsync_Throws_WhenNameIsEmpty(string name)
    {
        await Assert.ThrowsAsync<ArgumentException>(() => _service.CreateAsync(new CreateBoardDto(name)));
    }

    [Fact]
    public async Task CreateAsync_Throws_WhenNameIsTooLong()
    {
        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.CreateAsync(new CreateBoardDto(new string('a', 101))));
    }

    [Fact]
    public async Task CreateAsync_TrimsAndNormalizesName()
    {
        var result = await _service.CreateAsync(new CreateBoardDto("  Human Nature ", "  "));

        Assert.Equal("Human Nature", result.Name);
        Assert.Null(result.Description);
        await _repository.Received(1).AddAsync(Arg.Is<Board>(b =>
            b.UserId == TestUserId && b.NormalizedName == "HUMAN NATURE"));
    }

    [Fact]
    public async Task CreateAsync_ThrowsConflict_WhenNameExistsInAnyCase()
    {
        _repository.NameExistsAsync(TestUserId, "GRACE").Returns(true);

        await Assert.ThrowsAsync<ConflictException>(() => _service.CreateAsync(new CreateBoardDto("grace")));
        await _repository.DidNotReceive().AddAsync(Arg.Any<Board>());
    }

    [Fact]
    public async Task UpdateAsync_ThrowsConflict_WhenRenamingToAnotherBoardsName()
    {
        _repository.GetByIdAsync(3).Returns(new Board { Id = 3, UserId = TestUserId, Name = "Faith" });
        _repository.NameExistsAsync(TestUserId, "GRACE", 3).Returns(true);

        await Assert.ThrowsAsync<ConflictException>(() => _service.UpdateAsync(3, new UpdateBoardDto("Grace")));
    }

    [Fact]
    public async Task UpdateAsync_AllowsChangingCaseOfOwnName()
    {
        var board = new Board { Id = 3, UserId = TestUserId, Name = "grace", NormalizedName = "GRACE" };
        _repository.GetByIdAsync(3).Returns(board);
        _repository.NameExistsAsync(TestUserId, "GRACE", 3).Returns(false);

        await _service.UpdateAsync(3, new UpdateBoardDto("Grace"));

        Assert.Equal("Grace", board.Name);
        await _repository.Received(1).UpdateAsync(board);
    }

    [Fact]
    public async Task GetByIdAsync_ThrowsNotFound_ForAnotherUsersBoard()
    {
        _repository.GetByIdAsync(3).Returns(new Board { Id = 3, UserId = 999 });

        await Assert.ThrowsAsync<NotFoundException>(() => _service.GetByIdAsync(3));
    }

    [Fact]
    public async Task DeleteAsync_DeletesOnlyTheBoard()
    {
        var board = new Board { Id = 3, UserId = TestUserId };
        _repository.GetByIdAsync(3).Returns(board);

        await _service.DeleteAsync(3);

        await _repository.Received(1).DeleteAsync(board);
        await _notes.DidNotReceive().DeleteAsync(Arg.Any<Note>());
    }

    [Fact]
    public async Task AddNoteAsync_ThrowsNotFound_WhenNoteBelongsToAnotherUser()
    {
        _repository.GetByIdAsync(3).Returns(new Board { Id = 3, UserId = TestUserId });
        _notes.GetByIdAsync(7).Returns(new Note { Id = 7, UserId = 999 });

        await Assert.ThrowsAsync<NotFoundException>(() => _service.AddNoteAsync(3, 7));
        await _repository.DidNotReceive().AddLinkAsync(Arg.Any<BoardNote>());
    }

    [Fact]
    public async Task AddNoteAsync_IsIdempotent()
    {
        _repository.GetByIdAsync(3).Returns(new Board { Id = 3, UserId = TestUserId });
        _notes.GetByIdAsync(7).Returns(new Note { Id = 7, UserId = TestUserId });
        _repository.LinkExistsAsync(3, 7).Returns(true);

        await _service.AddNoteAsync(3, 7);

        await _repository.DidNotReceive().AddLinkAsync(Arg.Any<BoardNote>());
    }

    [Fact]
    public async Task FindByNameAsync_LooksUpByNormalizedName()
    {
        _repository.GetByNormalizedNameAsync(TestUserId, "HUMAN NATURE")
            .Returns(new Board { Id = 3, UserId = TestUserId, Name = "Human Nature" });
        _repository.GetDtoAsync(3).Returns(new BoardDto(3, "Human Nature", null, DateTime.UtcNow, 2));

        var result = await _service.FindByNameAsync(" human nature ");

        Assert.Equal(3, result!.Id);
    }

    // ---- Canvas layout ----

    private void OwnedBoardWithLinks(params BoardNote[] links)
    {
        _repository.GetByIdAsync(3).Returns(new Board { Id = 3, UserId = TestUserId });
        _repository.GetLinksAsync(3).Returns(links);
    }

    [Fact]
    public async Task UpdateLayoutAsync_SetsPositionsOfNotesOnTheBoard()
    {
        var a = new BoardNote { BoardId = 3, NoteId = 7 };
        var b = new BoardNote { BoardId = 3, NoteId = 8, X = 10, Y = 10 };
        OwnedBoardWithLinks(a, b);

        await _service.UpdateLayoutAsync(3, new UpdateBoardLayoutDto([new(7, 120.04, -40.26)]));

        Assert.Equal(120.0, a.X);
        Assert.Equal(-40.3, a.Y);
        Assert.Equal(10, b.X); // not sent, so unchanged
        await _repository.Received(1).SaveChangesAsync();
    }

    [Fact]
    public async Task UpdateLayoutAsync_RejectsNotesThatAreNotOnTheBoard()
    {
        OwnedBoardWithLinks(new BoardNote { BoardId = 3, NoteId = 7 });

        await Assert.ThrowsAsync<ArgumentException>(() =>
            _service.UpdateLayoutAsync(3, new UpdateBoardLayoutDto([new(7, 0, 0), new(99, 0, 0)])));
        await _repository.DidNotReceive().SaveChangesAsync();
    }

    [Theory]
    [InlineData(double.NaN, 0)]
    [InlineData(double.PositiveInfinity, 0)]
    [InlineData(0, 2_000_000)]
    public async Task UpdateLayoutAsync_RejectsInvalidCoordinates(double x, double y)
    {
        OwnedBoardWithLinks(new BoardNote { BoardId = 3, NoteId = 7 });

        await Assert.ThrowsAsync<ArgumentException>(() =>
            _service.UpdateLayoutAsync(3, new UpdateBoardLayoutDto([new(7, x, y)])));
    }

    [Fact]
    public async Task UpdateLayoutAsync_RejectsDuplicateNotes()
    {
        OwnedBoardWithLinks(new BoardNote { BoardId = 3, NoteId = 7 });

        await Assert.ThrowsAsync<ArgumentException>(() =>
            _service.UpdateLayoutAsync(3, new UpdateBoardLayoutDto([new(7, 0, 0), new(7, 1, 1)])));
    }

    [Fact]
    public async Task UpdateLayoutAsync_ThrowsNotFound_ForAnotherUsersBoard()
    {
        _repository.GetByIdAsync(3).Returns(new Board { Id = 3, UserId = 999 });

        await Assert.ThrowsAsync<NotFoundException>(() =>
            _service.UpdateLayoutAsync(3, new UpdateBoardLayoutDto([])));
        await _repository.DidNotReceive().GetLinksAsync(3);
    }

    [Fact]
    public async Task GetLayoutAsync_ReturnsOnlyPlacedNotes()
    {
        OwnedBoardWithLinks(
            new BoardNote { BoardId = 3, NoteId = 7, X = 1, Y = 2 },
            new BoardNote { BoardId = 3, NoteId = 8 });

        var layout = await _service.GetLayoutAsync(3);

        Assert.Equal([new BoardNotePositionDto(7, 1, 2)], layout);
    }
}
