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
        var hasReference = BibleReference.Validate(dto.Book, dto.Chapter, dto.StartVerse, dto.EndVerse);
        var workspace = dto.Workspace ?? Workspace.Bible;
        EnsureReferenceFitsWorkspace(hasReference, workspace);
        var attribution = NormalizeAttribution(dto.Attribution);

        var now = DateTime.UtcNow;
        var note = new Note
        {
            Workspace = workspace,
            Kind = dto.Kind ?? NoteKind.Reflection,
            Content = dto.Content,
            Attribution = attribution,
            Book = dto.Book,
            Chapter = dto.Chapter,
            StartVerse = dto.StartVerse,
            EndVerse = dto.EndVerse,
            CreatedAt = now,
            UserId = _currentUser.UserId
        };

        foreach (var board in await GetUserBoardsAsync(dto.BoardIds, note))
            note.BoardNotes.Add(new BoardNote { BoardId = board.Id, Board = board, AddedAt = now });

        if (hasReference)
            await LinkBookBoardAsync(note, now);

        var created = await _repository.AddAsync(note);
        return MapToDto(created);
    }

    public async Task UpdateAsync(int id, UpdateNoteDto dto)
    {
        ValidateContent(dto.Content);
        var hasReference = BibleReference.Validate(dto.Book, dto.Chapter, dto.StartVerse, dto.EndVerse);

        var note = await GetOwnedNoteAsync(id);
        EnsureReferenceFitsWorkspace(hasReference, note.Workspace);

        note.Content = dto.Content;
        note.Book = dto.Book;
        note.Chapter = dto.Chapter;
        note.StartVerse = dto.StartVerse;
        note.EndVerse = dto.EndVerse;

        if (dto.Kind is not null)
            note.Kind = dto.Kind.Value;

        if (dto.Attribution is not null)
            note.Attribution = NormalizeAttribution(dto.Attribution);

        var now = DateTime.UtcNow;

        if (dto.BoardIds is not null)
        {
            // Only the user's own boards are replaced; book boards follow the reference.
            var boards = await GetUserBoardsAsync(dto.BoardIds, note);
            var wanted = boards.Select(b => b.Id).ToHashSet();

            foreach (var link in note.BoardNotes
                         .Where(bn => bn.Board.Kind == BoardKind.Board && !wanted.Contains(bn.BoardId)).ToList())
                note.BoardNotes.Remove(link);

            var existing = note.BoardNotes.Select(bn => bn.BoardId).ToHashSet();
            foreach (var board in boards.Where(b => !existing.Contains(b.Id)))
                note.BoardNotes.Add(new BoardNote { BoardId = board.Id, Board = board, NoteId = note.Id, AddedAt = now });
        }

        // Moving the note to another book, or making it standalone, moves it
        // between book canvases.
        foreach (var link in note.BoardNotes
                     .Where(bn => bn.Board.Kind == BoardKind.Book && bn.Board.BookRef != note.Book).ToList())
            note.BoardNotes.Remove(link);
        if (hasReference)
            await LinkBookBoardAsync(note, now);

        note.UpdatedAt = now;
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

    private async Task LinkBookBoardAsync(Note note, DateTime now)
    {
        if (note.BoardNotes.Any(bn => bn.Board?.Kind == BoardKind.Book && bn.Board.BookRef == note.Book))
            return;

        var board = await BookBoards.GetOrCreateBibleBoardAsync(_boards, _currentUser.UserId, note.Book!);
        if (note.BoardNotes.Any(bn => bn.BoardId == board.Id))
            return;

        note.BoardNotes.Add(new BoardNote { BoardId = board.Id, Board = board, NoteId = note.Id, AddedAt = now });
    }

    // Every board id must belong to the caller and take this kind of note.
    // The not-found error does not reveal whether a board exists for someone else.
    private async Task<IReadOnlyList<Board>> GetUserBoardsAsync(IReadOnlyList<int>? boardIds, Note note)
    {
        if (boardIds is null || boardIds.Count == 0)
            return [];

        var distinct = boardIds.Distinct().ToList();
        var owned = await _boards.GetOwnedAsync(_currentUser.UserId, distinct);
        if (owned.Count != distinct.Count)
            throw new ArgumentException("One or more boards were not found.");

        foreach (var board in owned)
            BoardService.EnsureAccepts(board, note);

        return owned;
    }

    private static void EnsureReferenceFitsWorkspace(bool hasReference, Workspace workspace)
    {
        if (hasReference && workspace != Workspace.Bible)
            throw new ArgumentException("Only Bible notes can have a Bible reference.");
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

    // Lists the user's own boards; the book's canvas follows from the reference.
    private static NoteDto MapToDto(Note note)
        => new(note.Id, note.Workspace, note.Kind, note.Content, note.Attribution,
               note.Book, note.Chapter, note.StartVerse, note.EndVerse,
               note.CreatedAt, note.UpdatedAt,
               note.BoardNotes
                   .Where(bn => bn.Board is not null && bn.Board.Kind == BoardKind.Board)
                   .OrderBy(bn => bn.Board.Name)
                   .Select(bn => new NoteBoardDto(bn.BoardId, bn.Board.Name))
                   .ToList());
}
