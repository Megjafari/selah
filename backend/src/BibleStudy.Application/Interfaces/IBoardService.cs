using BibleStudy.Application.DTOs;
using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.Interfaces;

public interface IBoardService
{
    Task<IEnumerable<BoardDto>> GetAllAsync(BoardQuery query);
    Task<BoardDto?> FindByNameAsync(string name, Workspace? workspace);
    Task<BoardDto> GetByIdAsync(int id);
    Task<BoardDto> GetBibleBookBoardAsync(string book);
    Task<BoardDto> CreateAsync(CreateBoardDto dto);
    Task UpdateAsync(int id, UpdateBoardDto dto);
    Task DeleteAsync(int id);
    Task AddNoteAsync(int boardId, int noteId);
    Task RemoveNoteAsync(int boardId, int noteId);
    Task<IEnumerable<BoardNotePositionDto>> GetLayoutAsync(int boardId);
    Task UpdateLayoutAsync(int boardId, UpdateBoardLayoutDto dto);
}
