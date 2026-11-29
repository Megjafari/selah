using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.Services;

// Book boards are created on first use: the first note on Romans creates the
// Romans board, and so on. Named after the book id; the client shows the
// book's name.
public static class BookBoards
{
    public static async Task<Board> GetOrCreateBibleBoardAsync(IBoardRepository boards, int userId, string book)
    {
        var existing = await boards.GetBookBoardAsync(userId, Workspace.Bible, book);
        if (existing is not null)
            return existing;

        try
        {
            return await boards.AddAsync(new Board
            {
                Workspace = Workspace.Bible,
                Kind = BoardKind.Book,
                BookRef = book,
                Name = book,
                NormalizedName = Board.Normalize(book),
                CreatedAt = DateTime.UtcNow,
                UserId = userId
            });
        }
        catch (ConflictException)
        {
            // Created by a concurrent request.
            return (await boards.GetBookBoardAsync(userId, Workspace.Bible, book))!;
        }
    }
}
