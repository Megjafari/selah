using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.DTOs;

public record NoteBoardDto(int Id, string Name);

public record NoteDto(
    int Id,
    Workspace Workspace,
    NoteKind Kind,
    string Content,
    string? Attribution,
    string? Book,
    int? Chapter,
    int? StartVerse,
    int? EndVerse,
    int? LibraryBookId,
    string? LibraryBookTitle,
    string? Location,
    DateTime CreatedAt,
    DateTime? UpdatedAt,
    IReadOnlyList<NoteBoardDto> Boards);

// Book/Chapter/StartVerse/EndVerse: all set for a note on a Bible passage,
// all omitted for a standalone note. Kind defaults to Reflection.
// LibraryBookId (with an optional Location such as "p. 42") ties the note to
// a book in the caller's library instead. A note has at most one source.
// Workspace defaults to Library when LibraryBookId is set, otherwise Bible,
// and cannot change later. A Bible reference needs the Bible workspace and a
// library book the Library workspace.
// BoardIds: boards (owned by the caller) to put the note on. A note on a
// verse or a library book is also put on that book's board automatically.
public record CreateNoteDto(
    string Content,
    string? Book = null,
    int? Chapter = null,
    int? StartVerse = null,
    int? EndVerse = null,
    NoteKind? Kind = null,
    string? Attribution = null,
    IReadOnlyList<int>? BoardIds = null,
    Workspace? Workspace = null,
    int? LibraryBookId = null,
    string? Location = null);

// Content, the Bible reference, LibraryBookId and Location are replaced as
// sent (omit the source to make the note standalone). Kind, Attribution and BoardIds are left unchanged
// when omitted; send "" to clear Attribution and [] to remove all boards
// (book boards follow the note's source and are not affected).
public record UpdateNoteDto(
    string Content,
    string? Book = null,
    int? Chapter = null,
    int? StartVerse = null,
    int? EndVerse = null,
    NoteKind? Kind = null,
    string? Attribution = null,
    IReadOnlyList<int>? BoardIds = null,
    int? LibraryBookId = null,
    string? Location = null);

public record NoteQuery(
    Workspace? Workspace = null,
    string? Book = null,
    int? Chapter = null,
    int? BoardId = null,
    NoteKind? Kind = null,
    string? Search = null,
    int? LibraryBookId = null);
