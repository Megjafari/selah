using BibleStudy.Application.DTOs;
using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.Interfaces;

public interface INoteRepository : IGenericRepository<Note>
{
    Task<IEnumerable<Note>> QueryAsync(int userId, NoteQuery query);

    // Tracked, with BoardNotes and their boards loaded.
    Task<Note?> GetWithBoardsAsync(int id);

    // Persists changes to entities already tracked (e.g. from GetWithBoardsAsync).
    Task SaveChangesAsync();
}
