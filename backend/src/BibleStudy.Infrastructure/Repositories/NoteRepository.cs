using BibleStudy.Application.DTOs;
using BibleStudy.Application.Interfaces;
using BibleStudy.Domain.Entities;
using BibleStudy.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace BibleStudy.Infrastructure.Repositories;

public class NoteRepository : GenericRepository<Note>, INoteRepository
{
    public NoteRepository(AppDbContext context) : base(context)
    {
    }

    public async Task<IEnumerable<Note>> QueryAsync(int userId, NoteQuery query)
    {
        var notes = Context.Notes
            .AsNoTracking()
            .Include(n => n.BoardNotes).ThenInclude(bn => bn.Board)
            .Include(n => n.LibraryBook)
            .Where(n => n.UserId == userId);

        if (query.Workspace is not null)
            notes = notes.Where(n => n.Workspace == query.Workspace);

        if (query.Book is not null)
            notes = notes.Where(n => n.Book == query.Book);

        if (query.Chapter is not null)
            notes = notes.Where(n => n.Chapter == query.Chapter);

        if (query.LibraryBookId is not null)
            notes = notes.Where(n => n.LibraryBookId == query.LibraryBookId);

        if (query.Kind is not null)
            notes = notes.Where(n => n.Kind == query.Kind);

        if (query.BoardId is not null)
            notes = notes.Where(n => n.BoardNotes.Any(bn => bn.BoardId == query.BoardId));

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var pattern = $"%{EscapeLike(query.Search.Trim())}%";
            notes = notes.Where(n =>
                EF.Functions.ILike(n.Content, pattern, "\\") ||
                (n.Attribution != null && EF.Functions.ILike(n.Attribution, pattern, "\\")));
        }

        return await notes
            .OrderByDescending(n => n.CreatedAt)
            .AsSplitQuery()
            .ToListAsync();
    }

    public Task<Note?> GetWithBoardsAsync(int id)
        => Context.Notes
            .Include(n => n.BoardNotes).ThenInclude(bn => bn.Board)
            .Include(n => n.LibraryBook)
            .FirstOrDefaultAsync(n => n.Id == id);

    public Task SaveChangesAsync() => Context.SaveChangesAsync();

    private static string EscapeLike(string value)
        => value.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_");
}
