using BibleStudy.Application.DTOs;
using BibleStudy.Application.Interfaces;
using BibleStudy.Domain.Entities;
using BibleStudy.Application.Bible;

namespace BibleStudy.Application.Services;

public class ReadingProgressService : IReadingProgressService
{
    private readonly IChapterProgressRepository _progressRepository;
    private readonly IReadingActivityRepository _activityRepository;
    private readonly ICurrentUser _currentUser;

    // Total chapters in the Bible used for reset + stats.
    // Adjust if counting the apocrypha your KJV includes.
    private const int TotalChapters = 1189;

    public ReadingProgressService(
        IChapterProgressRepository progressRepository,
        IReadingActivityRepository activityRepository,
        ICurrentUser currentUser)
    {
        _progressRepository = progressRepository;
        _activityRepository = activityRepository;
        _currentUser = currentUser;
    }

    public async Task<IEnumerable<ChapterProgressDto>> GetProgressAsync()
    {
        var progress = await _progressRepository.GetAllByUserAsync(_currentUser.UserId);
        return progress.Select(p => new ChapterProgressDto(p.Book, p.Chapter, p.ReadAt));
    }

    public async Task<bool> ToggleChapterAsync(ToggleChapterDto dto)
    {
        var userId = _currentUser.UserId;
        var existing = await _progressRepository.GetByChapterAsync(userId, dto.Book, dto.Chapter);
        var today = DateOnly.FromDateTime(DateTime.UtcNow);

        if (existing is null)
        {
            // Mark as read: add progress + increment today's activity.
            await _progressRepository.AddAsync(new ChapterProgress
            {
                Book = dto.Book,
                Chapter = dto.Chapter,
                ReadAt = DateTime.UtcNow,
                UserId = userId
            });
            await AdjustActivityAsync(userId, today, +1);

            await ResetIfBibleCompleteAsync(userId);
            return true;
        }
        else
        {
            // Undo: remove progress + decrement today's activity.
            await _progressRepository.DeleteAsync(existing);
            await AdjustActivityAsync(userId, today, -1);
            return false;
        }
    }

    public async Task MarkBookReadAsync(MarkBookReadDto dto)
    {
        var userId = _currentUser.UserId;
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var newlyRead = 0;

        foreach (var chapter in dto.Chapters)
        {
            var existing = await _progressRepository.GetByChapterAsync(userId, dto.Book, chapter);
            if (existing is not null)
                continue; // already read, leave it

            await _progressRepository.AddAsync(new ChapterProgress
            {
                Book = dto.Book,
                Chapter = chapter,
                ReadAt = DateTime.UtcNow,
                UserId = userId
            });
            newlyRead++;
        }

        // One activity bump for all newly-read chapters today.
        if (newlyRead > 0)
        {
            await AdjustActivityAsync(userId, today, newlyRead);
            await ResetIfBibleCompleteAsync(userId);
        }
    }

    public async Task MarkAlreadyReadAsync(MarkBookReadDto dto)
    {
        var userId = _currentUser.UserId;

        foreach (var chapter in dto.Chapters)
        {
            var existing = await _progressRepository.GetByChapterAsync(userId, dto.Book, chapter);
            if (existing is not null)
                continue;

            await _progressRepository.AddAsync(new ChapterProgress
            {
                Book = dto.Book,
                Chapter = chapter,
                ReadAt = DateTime.UtcNow,
                UserId = userId
            });
        }

        await ResetIfBibleCompleteAsync(userId);
    }

    public async Task UnmarkChapterAsync(ToggleChapterDto dto)
    {
        var existing = await _progressRepository.GetByChapterAsync(_currentUser.UserId, dto.Book, dto.Chapter);
        if (existing is not null)
        {
            await _progressRepository.DeleteAsync(existing);
        }
    }

    public async Task<ReadingStatsDto> GetStatsAsync()
    {
        var progress = await _progressRepository.GetAllByUserAsync(_currentUser.UserId);
        var read = progress.Count();
        var percent = TotalChapters == 0 ? 0 : (double)read / TotalChapters * 100;
        return new ReadingStatsDto(read, TotalChapters, percent);
    }

    public async Task<FullStatsDto> GetFullStatsAsync()
    {
        var progress = await _progressRepository.GetAllByUserAsync(_currentUser.UserId);

        // Group read chapters by book for quick lookup.
        var readByBook = progress
            .GroupBy(p => p.Book)
            .ToDictionary(g => g.Key, g => g.Select(p => p.Chapter).ToHashSet());

        var ot = BuildTestamentStats(readByBook, "OT");
        var nt = BuildTestamentStats(readByBook, "NT");
        var whole = BuildTestamentStats(readByBook, null);

        return new FullStatsDto(ot, nt, whole);
    }

    // Counts chapters and completed books for a testament (or all if null).
    private static TestamentStatsDto BuildTestamentStats(
        Dictionary<string, HashSet<int>> readByBook, string? testament)
    {
        var books = testament is null
            ? BibleStructure.Books
            : BibleStructure.Books.Where(b => b.Testament == testament).ToList();

        var totalChapters = books.Sum(b => b.Chapters);
        var totalBooks = books.Count;

        var chaptersRead = 0;
        var booksRead = 0;

        foreach (var book in books)
        {
            var read = readByBook.TryGetValue(book.Id, out var chapters) ? chapters.Count : 0;
            chaptersRead += read;

            // A book counts as read when every one of its chapters is read.
            if (read >= book.Chapters)
                booksRead++;
        }

        var percent = totalChapters == 0 ? 0 : (double)chaptersRead / totalChapters * 100;
        return new TestamentStatsDto(chaptersRead, totalChapters, percent, booksRead, totalBooks);
    }

    public async Task<IEnumerable<ReadingActivityDto>> GetActivityAsync()
    {
        var activity = await _activityRepository.GetAllByUserAsync(_currentUser.UserId);
        return activity.Select(a => new ReadingActivityDto(a.Date, a.ChaptersRead));
    }

    // Increments or decrements a day's activity counter, creating or
    // removing the row as needed so the graph reflects net chapters read.
    private async Task AdjustActivityAsync(int userId, DateOnly date, int delta)
    {
        var activity = await _activityRepository.GetByDateAsync(userId, date);

        if (activity is null)
        {
            if (delta > 0)
            {
                await _activityRepository.AddAsync(new ReadingActivity
                {
                    Date = date,
                    ChaptersRead = delta,
                    UserId = userId
                });
            }
            return;
        }

        activity.ChaptersRead += delta;

        if (activity.ChaptersRead <= 0)
            await _activityRepository.DeleteAsync(activity);
        else
            await _activityRepository.UpdateAsync(activity);
    }

    // When every chapter has been read, clear progress so a new
    // read-through can start. Activity history is left untouched.
    private async Task ResetIfBibleCompleteAsync(int userId)
    {
        var progress = await _progressRepository.GetAllByUserAsync(userId);
        if (progress.Count() >= TotalChapters)
        {
            await _progressRepository.DeleteAllByUserAsync(userId);
        }
    }
}