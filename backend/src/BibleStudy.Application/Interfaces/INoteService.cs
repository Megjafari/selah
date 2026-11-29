using BibleStudy.Application.DTOs;

namespace BibleStudy.Application.Interfaces;

public interface INoteService
{
    Task<IEnumerable<NoteDto>> QueryAsync(NoteQuery query);
    Task<NoteDto> GetByIdAsync(int id);
    Task<NoteDto> CreateAsync(CreateNoteDto dto);
    Task UpdateAsync(int id, UpdateNoteDto dto);
    Task DeleteAsync(int id);
}
