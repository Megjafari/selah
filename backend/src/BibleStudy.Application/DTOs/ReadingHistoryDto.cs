namespace BibleStudy.Application.DTOs;

public record ChapterProgressDto(
    string Book,
    int Chapter,
    DateTime ReadAt);

public record ToggleChapterDto(
    string Book,
    int Chapter);

public record ReadingStatsDto(
    int ChaptersRead,
    int TotalChapters,
    double PercentComplete);

public record ReadingActivityDto(
    DateOnly Date,
    int ChaptersRead);

public record MarkBookReadDto(
    string Book,
    IEnumerable<int> Chapters);