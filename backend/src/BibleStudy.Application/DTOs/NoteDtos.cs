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
    DateTime CreatedAt,
    DateTime? UpdatedAt,
    IReadOnlyList<NoteBoardDto> Boards);

// Book/Chapter/StartVerse/EndVerse: all set for a note on a Bible passage,
// all omitted for a standalone note. Kind defaults to Reflection.
// Workspace defaults to Bible and cannot change later; a Bible reference
// needs the Bible workspace.
// BoardIds: boards (owned by the caller) to put the note on. A note on a
// verse is also put on its book's board automatically.
public record CreateNoteDto(
    string Content,
    string? Book = null,
    int? Chapter = null,
    int? StartVerse = null,
    int? EndVerse = null,
    NoteKind? Kind = null,
    string? Attribution = null,
    IReadOnlyList<int>? BoardIds = null,
    Workspace? Workspace = null);

// Content and the Bible reference are replaced as sent (omit the reference to
// make the note standalone). Kind, Attribution and BoardIds are left unchanged
// when omitted; send "" to clear Attribution and [] to remove all boards
// (book boards follow the Bible reference and are not affected).
public record UpdateNoteDto(
    string Content,
    string? Book = null,
    int? Chapter = null,
    int? StartVerse = null,
    int? EndVerse = null,
    NoteKind? Kind = null,
    string? Attribution = null,
    IReadOnlyList<int>? BoardIds = null);

public record NoteQuery(
    Workspace? Workspace = null,
    string? Book = null,
    int? Chapter = null,
    int? BoardId = null,
    NoteKind? Kind = null,
    string? Search = null);
