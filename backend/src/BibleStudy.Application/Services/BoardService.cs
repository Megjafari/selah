using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Application.Validation;
using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.Services;

public class BoardService : IBoardService
{
    public const int MaxNameLength = 100;
    public const int MaxDescriptionLength = 1000;
    public const int MaxLayoutPositions = 1000;
    public const double MaxCoordinate = 1_000_000;

    private readonly IBoardRepository _repository;
    private readonly INoteRepository _notes;
    private readonly ICurrentUser _currentUser;

    public BoardService(IBoardRepository repository, INoteRepository notes, ICurrentUser currentUser)
    {
        _repository = repository;
        _notes = notes;
        _currentUser = currentUser;
    }

    public Task<IEnumerable<BoardDto>> GetAllAsync(BoardQuery query)
        => _repository.GetAllByUserAsync(_currentUser.UserId, query);

    public async Task<BoardDto?> FindByNameAsync(string name, Workspace? workspace)
    {
        if (string.IsNullOrWhiteSpace(name))
            return null;

        var board = await _repository.GetByNormalizedNameAsync(
            _currentUser.UserId, Board.Normalize(name), workspace);
        return board is null ? null : await _repository.GetDtoAsync(board.Id);
    }

    public async Task<BoardDto> GetByIdAsync(int id)
    {
        await GetOwnedBoardAsync(id);
        return (await _repository.GetDtoAsync(id))!;
    }

    // The canvas for one book of the Bible, created on first visit.
    public async Task<BoardDto> GetBibleBookBoardAsync(string book)
    {
        if (!BibleReference.IsValidBook(book))
            throw new ArgumentException("Book must be a USFM book id such as GEN, JHN or 1SA.");

        var board = await BookBoards.GetOrCreateBibleBoardAsync(_repository, _currentUser.UserId, book);
        return (await _repository.GetDtoAsync(board.Id))!;
    }

    public async Task<BoardDto> CreateAsync(CreateBoardDto dto)
    {
        var (name, description) = Validate(dto.Name, dto.Description);
        var normalized = Board.Normalize(name);
        var workspace = dto.Workspace ?? Workspace.Shared;

        if (await _repository.NameExistsAsync(_currentUser.UserId, workspace, normalized))
            throw new ConflictException($"You already have a board named '{name}'.");

        var board = new Board
        {
            Workspace = workspace,
            Kind = BoardKind.Board,
            Name = name,
            NormalizedName = normalized,
            Description = description,
            CreatedAt = DateTime.UtcNow,
            UserId = _currentUser.UserId
        };

        var created = await _repository.AddAsync(board);
        return new BoardDto(created.Id, created.Name, created.Description, created.CreatedAt, 0,
            created.Workspace, created.Kind, created.BookRef);
    }

    public async Task UpdateAsync(int id, UpdateBoardDto dto)
    {
        var (name, description) = Validate(dto.Name, dto.Description);
        var normalized = Board.Normalize(name);
        var board = await GetOwnedBoardAsync(id);
        EnsureUserBoard(board, "renamed");

        if (await _repository.NameExistsAsync(_currentUser.UserId, board.Workspace, normalized, excludeBoardId: id))
            throw new ConflictException($"You already have a board named '{name}'.");

        board.Name = name;
        board.NormalizedName = normalized;
        board.Description = description;
        await _repository.UpdateAsync(board);
    }

    // Removes the board and its links; the notes themselves are kept.
    public async Task DeleteAsync(int id)
    {
        var board = await GetOwnedBoardAsync(id);
        EnsureUserBoard(board, "deleted");
        await _repository.DeleteAsync(board);
    }

    public async Task AddNoteAsync(int boardId, int noteId)
    {
        var board = await GetOwnedBoardAsync(boardId);
        var note = await GetOwnedNoteAsync(noteId);
        EnsureAccepts(board, note);

        if (await _repository.LinkExistsAsync(boardId, noteId))
            return;

        await _repository.AddLinkAsync(new BoardNote
        {
            BoardId = boardId,
            NoteId = noteId,
            AddedAt = DateTime.UtcNow
        });
    }

    public async Task RemoveNoteAsync(int boardId, int noteId)
    {
        var board = await GetOwnedBoardAsync(boardId);
        await GetOwnedNoteAsync(noteId);
        if (board.Kind == BoardKind.Book)
            throw new ArgumentException("A book's canvas holds every note on that book; notes cannot be removed from it.");
        await _repository.RemoveLinkAsync(boardId, noteId);
    }

    public async Task<IEnumerable<BoardNotePositionDto>> GetLayoutAsync(int boardId)
    {
        await GetOwnedBoardAsync(boardId);
        var links = await _repository.GetLinksAsync(boardId);
        return links
            .Where(bn => bn.X is not null && bn.Y is not null)
            .Select(bn => new BoardNotePositionDto(bn.NoteId, bn.X!.Value, bn.Y!.Value))
            .ToList();
    }

    // Saves card positions on the board's canvas. Only notes already on the
    // board can be placed; positions for other notes are rejected.
    public async Task UpdateLayoutAsync(int boardId, UpdateBoardLayoutDto dto)
    {
        await GetOwnedBoardAsync(boardId);

        var positions = dto.Positions ?? [];
        if (positions.Count > MaxLayoutPositions)
            throw new ArgumentException($"At most {MaxLayoutPositions} positions can be saved at once.");

        if (positions.Any(p => !IsValidCoordinate(p.X) || !IsValidCoordinate(p.Y)))
            throw new ArgumentException("Positions must be finite numbers within the canvas.");

        if (positions.Select(p => p.NoteId).Distinct().Count() != positions.Count)
            throw new ArgumentException("Each note can only be placed once.");

        var links = (await _repository.GetLinksAsync(boardId)).ToDictionary(bn => bn.NoteId);
        if (positions.Any(p => !links.ContainsKey(p.NoteId)))
            throw new ArgumentException("One or more notes are not on this board.");

        foreach (var position in positions)
        {
            links[position.NoteId].X = Math.Round(position.X, 1);
            links[position.NoteId].Y = Math.Round(position.Y, 1);
        }

        await _repository.SaveChangesAsync();
    }

    private static bool IsValidCoordinate(double value)
        => double.IsFinite(value) && Math.Abs(value) <= MaxCoordinate;

    private async Task<Board> GetOwnedBoardAsync(int id)
    {
        var board = await _repository.GetByIdAsync(id);
        if (board is null || board.UserId != _currentUser.UserId)
            throw new NotFoundException($"Board with id {id} was not found.");

        return board;
    }

    private async Task<Note> GetOwnedNoteAsync(int id)
    {
        var note = await _notes.GetByIdAsync(id);
        if (note is null || note.UserId != _currentUser.UserId)
            throw new NotFoundException($"Note with id {id} was not found.");
        return note;
    }

    private static void EnsureUserBoard(Board board, string action)
    {
        if (board.Kind == BoardKind.Book)
            throw new ArgumentException($"A book's canvas cannot be {action}.");
    }

    // Shared boards take any note; Bible and Library boards only their own.
    internal static void EnsureAccepts(Board board, Note note)
    {
        if (board.Kind == BoardKind.Book)
            throw new ArgumentException("Notes are added to a book's canvas automatically.");
        if (!board.Accepts(note))
            throw new ArgumentException(
                $"A {board.Workspace} board only takes {board.Workspace} notes; use a shared board to mix.");
    }

    private static (string Name, string? Description) Validate(string? name, string? description)
    {
        var trimmedName = name?.Trim();
        if (string.IsNullOrEmpty(trimmedName))
            throw new ArgumentException("Name is required.");

        if (trimmedName.Length > MaxNameLength)
            throw new ArgumentException($"Name can be at most {MaxNameLength} characters.");

        var trimmedDescription = description?.Trim();
        if (string.IsNullOrEmpty(trimmedDescription))
            trimmedDescription = null;

        if (trimmedDescription is { Length: > MaxDescriptionLength })
            throw new ArgumentException($"Description can be at most {MaxDescriptionLength} characters.");

        return (trimmedName, trimmedDescription);
    }
}
