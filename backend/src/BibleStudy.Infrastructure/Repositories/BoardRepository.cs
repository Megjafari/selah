using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Domain.Entities;
using BibleStudy.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace BibleStudy.Infrastructure.Repositories;

public class BoardRepository : GenericRepository<Board>, IBoardRepository
{
    public BoardRepository(AppDbContext context) : base(context)
    {
    }

    public async Task<IEnumerable<BoardDto>> GetAllByUserAsync(int userId, BoardQuery query)
    {
        var boards = Context.Boards.Where(b => b.UserId == userId);
        if (query.Workspace is not null)
            boards = boards.Where(b => b.Workspace == query.Workspace);
        if (query.Kind is not null)
            boards = boards.Where(b => b.Kind == query.Kind);

        return await boards
            .OrderBy(b => b.Name)
            .Select(ToDto)
            .ToListAsync();
    }

    public Task<BoardDto?> GetDtoAsync(int id)
        => Context.Boards.Where(b => b.Id == id).Select(ToDto).FirstOrDefaultAsync();

    public Task<Board?> GetByNormalizedNameAsync(int userId, string normalizedName, Workspace? workspace)
        => Context.Boards
            .Where(b => b.UserId == userId && b.Kind == BoardKind.Board && b.NormalizedName == normalizedName)
            .Where(b => workspace == null || b.Workspace == workspace)
            .OrderBy(b => b.Workspace)
            .FirstOrDefaultAsync();

    public Task<bool> NameExistsAsync(int userId, Workspace workspace, string normalizedName, int? excludeBoardId = null)
        => Context.Boards.AnyAsync(b =>
            b.UserId == userId && b.Kind == BoardKind.Board && b.Workspace == workspace
            && b.NormalizedName == normalizedName && b.Id != excludeBoardId);

    public Task<Board?> GetBookBoardAsync(int userId, Workspace workspace, string bookRef)
        => Context.Boards.FirstOrDefaultAsync(b =>
            b.UserId == userId && b.Kind == BoardKind.Book && b.Workspace == workspace && b.BookRef == bookRef);

    public Task<Board?> GetLibraryBookBoardAsync(int libraryBookId)
        => Context.Boards.FirstOrDefaultAsync(b => b.Kind == BoardKind.Book && b.LibraryBookId == libraryBookId);

    public async Task<IReadOnlyList<Board>> GetOwnedAsync(int userId, IEnumerable<int> boardIds)
    {
        var ids = boardIds.ToList();
        return await Context.Boards
            .Where(b => b.UserId == userId && ids.Contains(b.Id))
            .ToListAsync();
    }

    public Task<bool> LinkExistsAsync(int boardId, int noteId)
        => Context.BoardNotes.AnyAsync(bn => bn.BoardId == boardId && bn.NoteId == noteId);

    public async Task AddLinkAsync(BoardNote link)
    {
        Context.BoardNotes.Add(link);
        try
        {
            await Context.SaveChangesAsync();
        }
        catch (DbUpdateException ex) when (IsUniqueViolation(ex))
        {
            // Added concurrently by another request; the link exists, which is what was asked.
            Context.Entry(link).State = EntityState.Detached;
        }
    }

    public Task RemoveLinkAsync(int boardId, int noteId)
        => Context.BoardNotes
            .Where(bn => bn.BoardId == boardId && bn.NoteId == noteId)
            .ExecuteDeleteAsync();

    public async Task<IReadOnlyList<BoardNote>> GetLinksAsync(int boardId)
        => await Context.BoardNotes.Where(bn => bn.BoardId == boardId).ToListAsync();

    public Task SaveChangesAsync() => Context.SaveChangesAsync();

    // The unique (UserId, NormalizedName) index is the final guard against
    // duplicate names when two requests race past the service's check.
    public override async Task<Board> AddAsync(Board entity)
    {
        try
        {
            return await base.AddAsync(entity);
        }
        catch (DbUpdateException ex) when (IsUniqueViolation(ex))
        {
            Context.Entry(entity).State = EntityState.Detached;
            throw new ConflictException($"You already have a board named '{entity.Name}'.");
        }
    }

    public override async Task UpdateAsync(Board entity)
    {
        try
        {
            await base.UpdateAsync(entity);
        }
        catch (DbUpdateException ex) when (IsUniqueViolation(ex))
        {
            throw new ConflictException($"You already have a board named '{entity.Name}'.");
        }
    }

    private static readonly System.Linq.Expressions.Expression<Func<Board, BoardDto>> ToDto = b =>
        new BoardDto(b.Id, b.Name, b.Description, b.CreatedAt, b.BoardNotes.Count, b.Workspace, b.Kind, b.BookRef, b.LibraryBookId);

    private static bool IsUniqueViolation(DbUpdateException ex)
        => ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation };
}
