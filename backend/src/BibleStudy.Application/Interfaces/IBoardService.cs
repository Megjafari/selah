using BibleStudy.Application.DTOs;

namespace BibleStudy.Application.Interfaces;

public interface IBoardService
{
    Task<IEnumerable<BoardDto>> GetAllAsync();
    Task<BoardDto?> FindByNameAsync(string name);
    Task<BoardDto> GetByIdAsync(int id);
    Task<BoardDto> CreateAsync(CreateBoardDto dto);
    Task UpdateAsync(int id, UpdateBoardDto dto);
    Task DeleteAsync(int id);
    Task AddNoteAsync(int boardId, int noteId);
    Task RemoveNoteAsync(int boardId, int noteId);
}
