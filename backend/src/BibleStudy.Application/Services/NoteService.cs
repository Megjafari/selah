using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Application.Validation;
using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.Services;

public class NoteService : INoteService
{
    public const int MaxAttributionLength = 300;
    public const int MaxSearchLength = 200;

    private readonly INoteRepository _repository;
    private readonly IBoardRepository _boards;
    private readonly ICurrentUser _currentUser;

    public NoteService(INoteRepository repository, IBoardRepository boards, ICurrentUser currentUser)
    {
        _repository = repository;
        _boards = boards;
        _currentUser = currentUser;
    }

    public async Task<IEnumerable<NoteDto>> QueryAsync(NoteQuery query)
    {
        if (query.Book is not null && !BibleReference.IsValidBook(query.Book))
            throw new ArgumentException("Book must be a USFM book id such as GEN, JHN or 1SA.");

        if (query.Search is { Length: > MaxSearchLength })
            throw new ArgumentException($"Search text can be at most {MaxSearchLength} characters.");

        var notes = await _repository.QueryAsync(_currentUser.UserId, query);
        return notes.Select(MapToDto);
    }

    public async Task<NoteDto> GetByIdAsync(int id)
    {
        var note = await GetOwnedNoteAsync(id);
        return MapToDto(note);
    }

    public async Task<NoteDto> CreateAsync(CreateNoteDto dto)
    {
        ValidateContent(dto.Content);
        BibleReference.Validate(dto.Book, dto.Chapter, dto.StartVerse, dto.EndVerse);
        var attribution = NormalizeAttribution(dto.Attribution);
        var boards = await GetOwnedBoardsAsync(dto.BoardIds);

        var now = DateTime.UtcNow;
        var note = new Note
        {
            Kind = dto.Kind ?? NoteKind.Reflection,
            Content = dto.Content,
            Attribution = attribution,
            Book = dto.Book,
            Chapter = dto.Chapter,
            StartVerse = dto.StartVerse,
            EndVerse = dto.EndVerse,
            CreatedAt = now,
            UserId = _currentUser.UserId,
            BoardNotes = boards.Select(b => new BoardNote { BoardId = b.Id, Board = b, AddedAt = now }).ToList()
        };

        var created = await _repository.AddAsync(note);
        return MapToDto(created);
    }

    public async Task UpdateAsync(int id, UpdateNoteDto dto)
    {
        ValidateContent(dto.Content);
        BibleReference.Validate(dto.Book, dto.Chapter, dto.StartVerse, dto.EndVerse);

        var note = await GetOwnedNoteAsync(id);

        note.Content = dto.Content;
        note.Book = dto.Book;
        note.Chapter = dto.Chapter;
        note.StartVerse = dto.StartVerse;
        note.EndVerse = dto.EndVerse;

        if (dto.Kind is not null)
            note.Kind = dto.Kind.Value;

        if (dto.Attribution is not null)
            note.Attribution = NormalizeAttribution(dto.Attribution);

        if (dto.BoardIds is not null)
        {
            var boards = await GetOwnedBoardsAsync(dto.BoardIds);
            var wanted = boards.Select(b => b.Id).ToHashSet();

            foreach (var link in note.BoardNotes.Where(bn => !wanted.Contains(bn.BoardId)).ToList())
                note.BoardNotes.Remove(link);

            var now = DateTime.UtcNow;
            var existing = note.BoardNotes.Select(bn => bn.BoardId).ToHashSet();
            foreach (var board in boards.Where(b => !existing.Contains(b.Id)))
                note.BoardNotes.Add(new BoardNote { BoardId = board.Id, Board = board, NoteId = note.Id, AddedAt = now });
        }

        note.UpdatedAt = DateTime.UtcNow;
        await _repository.SaveChangesAsync();
    }

    public async Task DeleteAsync(int id)
    {
        var note = await GetOwnedNoteAsync(id);
        await _repository.DeleteAsync(note);
    }

    private async Task<Note> GetOwnedNoteAsync(int id)
    {
        var note = await _repository.GetWithBoardsAsync(id);
        if (note is null || note.UserId != _currentUser.UserId)
            throw new NotFoundException($"Note with id {id} was not found.");

        return note;
    }

    // Every board id must belong to the caller. The error does not reveal
    // whether a board exists for someone else.
    private async Task<IReadOnlyList<Board>> GetOwnedBoardsAsync(IReadOnlyList<int>? boardIds)
    {
        if (boardIds is null || boardIds.Count == 0)
            return [];

        var distinct = boardIds.Distinct().ToList();
        var owned = await _boards.GetOwnedAsync(_currentUser.UserId, distinct);
        if (owned.Count != distinct.Count)
            throw new ArgumentException("One or more boards were not found.");

        return owned;
    }

    private static void ValidateContent(string content)
    {
        if (string.IsNullOrWhiteSpace(content))
            throw new ArgumentException("Content is required.");
    }

    private static string? NormalizeAttribution(string? attribution)
    {
        var trimmed = attribution?.Trim();
        if (string.IsNullOrEmpty(trimmed))
            return null;

        if (trimmed.Length > MaxAttributionLength)
            throw new ArgumentException($"Attribution can be at most {MaxAttributionLength} characters.");

        return trimmed;
    }

    private static NoteDto MapToDto(Note note)
        => new(note.Id, note.Kind, note.Content, note.Attribution,
               note.Book, note.Chapter, note.StartVerse, note.EndVerse,
               note.CreatedAt, note.UpdatedAt,
               note.BoardNotes
                   .Where(bn => bn.Board is not null)
                   .OrderBy(bn => bn.Board.Name)
                   .Select(bn => new NoteBoardDto(bn.BoardId, bn.Board.Name))
                   .ToList());
}
