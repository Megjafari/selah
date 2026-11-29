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
    public const int MaxLocationLength = 100;

    private readonly INoteRepository _repository;
    private readonly IBoardRepository _boards;
    private readonly ILibraryBookRepository _libraryBooks;
    private readonly ICurrentUser _currentUser;

    public NoteService(
        INoteRepository repository, IBoardRepository boards,
        ILibraryBookRepository libraryBooks, ICurrentUser currentUser)
    {
        _repository = repository;
        _boards = boards;
        _libraryBooks = libraryBooks;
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
        var libraryBook = await GetLibraryBookAsync(dto.LibraryBookId, hasReference);
        var location = NormalizeLocation(dto.Location, libraryBook);
        var workspace = dto.Workspace ?? (libraryBook is null ? Workspace.Bible : Workspace.Library);
        EnsureSourceFitsWorkspace(hasReference, libraryBook, workspace);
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
            LibraryBookId = libraryBook?.Id,
            LibraryBook = libraryBook,
            Location = location,
            CreatedAt = now,
            UserId = _currentUser.UserId
        };

        foreach (var board in await GetUserBoardsAsync(dto.BoardIds, note))
            note.BoardNotes.Add(new BoardNote { BoardId = board.Id, Board = board, AddedAt = now });

        await SyncBookBoardAsync(note, now);

        var created = await _repository.AddAsync(note);
        return MapToDto(created);
    }

    public async Task UpdateAsync(int id, UpdateNoteDto dto)
    {
        ValidateContent(dto.Content);
        var hasReference = BibleReference.Validate(dto.Book, dto.Chapter, dto.StartVerse, dto.EndVerse);
        var libraryBook = await GetLibraryBookAsync(dto.LibraryBookId, hasReference);
        var location = NormalizeLocation(dto.Location, libraryBook);

        var note = await GetOwnedNoteAsync(id);
        EnsureSourceFitsWorkspace(hasReference, libraryBook, note.Workspace);

        note.Content = dto.Content;
        note.Book = dto.Book;
        note.Chapter = dto.Chapter;
        note.StartVerse = dto.StartVerse;
        note.EndVerse = dto.EndVerse;
        note.LibraryBookId = libraryBook?.Id;
        note.LibraryBook = libraryBook;
        note.Location = location;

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
        await SyncBookBoardAsync(note, now);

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

    // Keeps the note on exactly the canvas of the book it is about: removes
    // links to other book canvases and adds the right one, created on first use.
    private async Task SyncBookBoardAsync(Note note, DateTime now)
    {
        foreach (var link in note.BoardNotes
                     .Where(bn => bn.Board?.Kind == BoardKind.Book && !IsBookBoardFor(bn.Board, note)).ToList())
            note.BoardNotes.Remove(link);

        if (note.Book is null && note.LibraryBook is null)
            return;
        if (note.BoardNotes.Any(bn => bn.Board?.Kind == BoardKind.Book))
            return;

        var board = note.LibraryBook is not null
            ? await BookBoards.GetOrCreateLibraryBoardAsync(_boards, note.LibraryBook)
            : await BookBoards.GetOrCreateBibleBoardAsync(_boards, _currentUser.UserId, note.Book!);
        if (note.BoardNotes.Any(bn => bn.BoardId == board.Id))
            return;

        note.BoardNotes.Add(new BoardNote { BoardId = board.Id, Board = board, NoteId = note.Id, AddedAt = now });
    }

    private static bool IsBookBoardFor(Board board, Note note)
        => note.LibraryBookId is not null
            ? board.LibraryBookId == note.LibraryBookId
            : note.Book is not null && board.BookRef == note.Book;

    // The book must be in the caller's library. The error does not reveal
    // whether the id exists for someone else.
    private async Task<LibraryBook?> GetLibraryBookAsync(int? libraryBookId, bool hasReference)
    {
        if (libraryBookId is null)
            return null;
        if (hasReference)
            throw new ArgumentException("A note can have a Bible reference or a library book, not both.");

        var book = await _libraryBooks.GetByIdAsync(libraryBookId.Value);
        if (book is null || book.UserId != _currentUser.UserId)
            throw new ArgumentException("The book was not found in your library.");
        return book;
    }

    private static string? NormalizeLocation(string? location, LibraryBook? book)
    {
        var trimmed = location?.Trim();
        if (string.IsNullOrEmpty(trimmed))
            return null;
        if (book is null)
            throw new ArgumentException("A location needs a library book.");
        if (trimmed.Length > MaxLocationLength)
            throw new ArgumentException($"Location can be at most {MaxLocationLength} characters.");
        return trimmed;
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

    private static void EnsureSourceFitsWorkspace(bool hasReference, LibraryBook? book, Workspace workspace)
    {
        if (hasReference && workspace != Workspace.Bible)
            throw new ArgumentException("Only Bible notes can have a Bible reference.");
        if (book is not null && workspace != Workspace.Library)
            throw new ArgumentException("Only Library notes can be on a library book.");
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
               note.LibraryBookId, note.LibraryBook?.Title, note.Location,
               note.CreatedAt, note.UpdatedAt,
               note.BoardNotes
                   .Where(bn => bn.Board is not null && bn.Board.Kind == BoardKind.Board)
                   .OrderBy(bn => bn.Board.Name)
                   .Select(bn => new NoteBoardDto(bn.BoardId, bn.Board.Name))
                   .ToList());
}
