using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.Services;

public class BoardService : IBoardService
{
    public const int MaxNameLength = 100;
    public const int MaxDescriptionLength = 1000;

    private readonly IBoardRepository _repository;
    private readonly INoteRepository _notes;
    private readonly ICurrentUser _currentUser;

    public BoardService(IBoardRepository repository, INoteRepository notes, ICurrentUser currentUser)
    {
        _repository = repository;
        _notes = notes;
        _currentUser = currentUser;
    }

    public Task<IEnumerable<BoardDto>> GetAllAsync()
        => _repository.GetAllByUserAsync(_currentUser.UserId);

    public async Task<BoardDto?> FindByNameAsync(string name)
    {
        if (string.IsNullOrWhiteSpace(name))
            return null;

        var board = await _repository.GetByNormalizedNameAsync(_currentUser.UserId, Board.Normalize(name));
        return board is null ? null : await _repository.GetDtoAsync(board.Id);
    }

    public async Task<BoardDto> GetByIdAsync(int id)
    {
        await GetOwnedBoardAsync(id);
        return (await _repository.GetDtoAsync(id))!;
    }

    public async Task<BoardDto> CreateAsync(CreateBoardDto dto)
    {
        var (name, description) = Validate(dto.Name, dto.Description);
        var normalized = Board.Normalize(name);

        if (await _repository.NameExistsAsync(_currentUser.UserId, normalized))
            throw new ConflictException($"You already have a board named '{name}'.");

        var board = new Board
        {
            Name = name,
            NormalizedName = normalized,
            Description = description,
            CreatedAt = DateTime.UtcNow,
            UserId = _currentUser.UserId
        };

        var created = await _repository.AddAsync(board);
        return new BoardDto(created.Id, created.Name, created.Description, created.CreatedAt, 0);
    }

    public async Task UpdateAsync(int id, UpdateBoardDto dto)
    {
        var (name, description) = Validate(dto.Name, dto.Description);
        var normalized = Board.Normalize(name);
        var board = await GetOwnedBoardAsync(id);

        if (await _repository.NameExistsAsync(_currentUser.UserId, normalized, excludeBoardId: id))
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
        await _repository.DeleteAsync(board);
    }

    public async Task AddNoteAsync(int boardId, int noteId)
    {
        await GetOwnedBoardAsync(boardId);
        await GetOwnedNoteAsync(noteId);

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
        await GetOwnedBoardAsync(boardId);
        await GetOwnedNoteAsync(noteId);
        await _repository.RemoveLinkAsync(boardId, noteId);
    }

    private async Task<Board> GetOwnedBoardAsync(int id)
    {
        var board = await _repository.GetByIdAsync(id);
        if (board is null || board.UserId != _currentUser.UserId)
            throw new NotFoundException($"Board with id {id} was not found.");

        return board;
    }

    private async Task GetOwnedNoteAsync(int id)
    {
        var note = await _notes.GetByIdAsync(id);
        if (note is null || note.UserId != _currentUser.UserId)
            throw new NotFoundException($"Note with id {id} was not found.");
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
