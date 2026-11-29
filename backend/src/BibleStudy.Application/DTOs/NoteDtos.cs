using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.DTOs;

public record NoteBoardDto(int Id, string Name);

public record NoteDto(
    int Id,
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
// BoardIds: boards (owned by the caller) to put the note on.
public record CreateNoteDto(
    string Content,
    string? Book = null,
    int? Chapter = null,
    int? StartVerse = null,
    int? EndVerse = null,
    NoteKind? Kind = null,
    string? Attribution = null,
    IReadOnlyList<int>? BoardIds = null);

// Content and the Bible reference are replaced as sent (omit the reference to
// make the note standalone). Kind, Attribution and BoardIds are left unchanged
// when omitted; send "" to clear Attribution and [] to remove all boards.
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
    string? Book = null,
    int? Chapter = null,
    int? BoardId = null,
    NoteKind? Kind = null,
    string? Search = null);
