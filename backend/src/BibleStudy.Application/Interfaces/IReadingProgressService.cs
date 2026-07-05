using BibleStudy.Application.DTOs;

namespace BibleStudy.Application.Interfaces;

public interface IReadingProgressService
{
    Task<IEnumerable<ChapterProgressDto>> GetProgressAsync();
    Task<bool> ToggleChapterAsync(ToggleChapterDto dto);
    Task<ReadingStatsDto> GetStatsAsync();
    Task<IEnumerable<ReadingActivityDto>> GetActivityAsync();
    Task MarkBookReadAsync(MarkBookReadDto dto);
    Task MarkAlreadyReadAsync(MarkBookReadDto dto);
    Task<FullStatsDto> GetFullStatsAsync();
    Task UnmarkChapterAsync(ToggleChapterDto dto);
}