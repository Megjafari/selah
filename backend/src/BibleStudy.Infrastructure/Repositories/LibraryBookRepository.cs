using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Application.Services;
using BibleStudy.Domain.Entities;
using BibleStudy.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace BibleStudy.Infrastructure.Repositories;

public class LibraryBookRepository : GenericRepository<LibraryBook>, ILibraryBookRepository
{
    public LibraryBookRepository(AppDbContext context) : base(context)
    {
    }

    // Currently reading first, then want to read, then finished. Within each:
    // books the user has not placed, newest first, then the placed ones in
    // the order the user put them.
    public async Task<IEnumerable<LibraryBookDto>> GetAllByUserAsync(int userId, ReadingStatus? status)
    {
        var books = Context.LibraryBooks.Where(b => b.UserId == userId);
        if (status is not null)
            books = books.Where(b => b.Status == status);

        var list = await books.Select(ToDto).ToListAsync();
        return list
            .OrderBy(b => b.Status switch
            {
                ReadingStatus.Reading => 0,
                ReadingStatus.WantToRead => 1,
                _ => 2
            })
            .ThenBy(b => b.ShelfPosition is not null)
            .ThenBy(b => b.ShelfPosition)
            .ThenByDescending(b => b.Status == ReadingStatus.Finished ? b.FinishedAt : b.CreatedAt)
            .ToList();
    }

    public async Task<List<LibraryBook>> GetOnShelfAsync(int userId, ReadingStatus status)
        => await Context.LibraryBooks.Where(b => b.UserId == userId && b.Status == status).ToListAsync();

    public Task SaveAsync() => Context.SaveChangesAsync();

    public Task<LibraryBookDto?> GetDtoAsync(int id)
        => Context.LibraryBooks.Where(b => b.Id == id).Select(ToDto).FirstOrDefaultAsync();

    public Task<bool> OpenLibraryKeyExistsAsync(int userId, string openLibraryKey)
        => Context.LibraryBooks.AnyAsync(b => b.UserId == userId && b.OpenLibraryKey == openLibraryKey);

    public Task<bool> GoogleBooksIdExistsAsync(int userId, string googleBooksId)
        => Context.LibraryBooks.AnyAsync(b => b.UserId == userId && b.GoogleBooksId == googleBooksId);

    public async Task<OwnedBookKeys> GetOwnedKeysAsync(int userId)
    {
        var books = await Context.LibraryBooks
            .Where(b => b.UserId == userId)
            .Select(b => new { b.GoogleBooksId, b.OpenLibraryKey, b.Title })
            .ToListAsync();
        return new OwnedBookKeys(
            books.Select(b => b.GoogleBooksId).OfType<string>().ToHashSet(),
            books.Select(b => b.OpenLibraryKey).OfType<string>().ToHashSet(),
            books.Select(b => LibraryService.NormalizeTitle(b.Title)).ToHashSet());
    }

    public async Task DeleteWithCanvasAsync(LibraryBook book)
    {
        await using var transaction = await Context.Database.BeginTransactionAsync();

        // The notes stay; without the book their location no longer means anything.
        await Context.Notes
            .Where(n => n.LibraryBookId == book.Id)
            .ExecuteUpdateAsync(n => n
                .SetProperty(x => x.LibraryBookId, (int?)null)
                .SetProperty(x => x.Location, (string?)null));

        // The book's canvas goes with it (cascade), and with it the notes' links to it.
        Context.LibraryBooks.Remove(book);
        await Context.SaveChangesAsync();
        await transaction.CommitAsync();
    }

    // The unique (UserId, OpenLibraryKey) index catches two concurrent adds.
    public override async Task<LibraryBook> AddAsync(LibraryBook entity)
    {
        try
        {
            return await base.AddAsync(entity);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            Context.Entry(entity).State = EntityState.Detached;
            throw new ConflictException("This book is already in your library.");
        }
    }

    private static readonly System.Linq.Expressions.Expression<Func<LibraryBook, LibraryBookDto>> ToDto = b =>
        new LibraryBookDto(b.Id, b.OpenLibraryKey, b.GoogleBooksId, b.Title, b.Authors, b.CoverId, b.CoverUrl,
            b.Publisher, b.Description, b.Categories, b.FirstPublishYear, b.PageCount, b.Status, b.Rating, b.Notes.Count, b.CreatedAt, b.UpdatedAt, b.FinishedAt, b.ShelfPosition);
}
