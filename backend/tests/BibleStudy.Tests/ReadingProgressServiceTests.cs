using BibleStudy.Application.DTOs;
using BibleStudy.Application.Interfaces;
using BibleStudy.Application.Services;
using BibleStudy.Domain.Entities;
using NSubstitute;

namespace BibleStudy.Tests;

public class ReadingProgressServiceTests
{
    private readonly IChapterProgressRepository _progressRepository;
    private readonly IReadingActivityRepository _activityRepository;
    private readonly ICurrentUser _currentUser;
    private readonly ReadingProgressService _service;
    private const int TestUserId = 1;

    public ReadingProgressServiceTests()
    {
        // Arrange (shared): mocked repositories and current user
        _progressRepository = Substitute.For<IChapterProgressRepository>();
        _activityRepository = Substitute.For<IReadingActivityRepository>();
        _currentUser = Substitute.For<ICurrentUser>();
        _currentUser.UserId.Returns(TestUserId);
        _service = new ReadingProgressService(_progressRepository, _activityRepository, _currentUser);
    }

    [Fact]
    public async Task ToggleChapterAsync_MarksAsRead_WhenNotYetRead()
    {
        // Arrange: chapter is not yet in progress
        _progressRepository.GetByChapterAsync(TestUserId, "JHN", 1).Returns((ChapterProgress?)null);
        _progressRepository.GetAllByUserAsync(TestUserId).Returns(new List<ChapterProgress>());

        // Act
        var result = await _service.ToggleChapterAsync(new ToggleChapterDto("JHN", 1));

        // Assert: returns true and a progress row is added
        Assert.True(result);
        await _progressRepository.Received(1).AddAsync(
            Arg.Is<ChapterProgress>(cp => cp.Book == "JHN" && cp.Chapter == 1 && cp.UserId == TestUserId));
    }

    [Fact]
    public async Task ToggleChapterAsync_Undoes_WhenAlreadyRead()
    {
        // Arrange: chapter is already read
        var existing = new ChapterProgress { Id = 5, Book = "JHN", Chapter = 1, UserId = TestUserId };
        _progressRepository.GetByChapterAsync(TestUserId, "JHN", 1).Returns(existing);

        // Act
        var result = await _service.ToggleChapterAsync(new ToggleChapterDto("JHN", 1));

        // Assert: returns false and the progress row is removed
        Assert.False(result);
        await _progressRepository.Received(1).DeleteAsync(existing);
    }

    [Fact]
    public async Task ToggleChapterAsync_CreatesActivityRow_WhenNoneExistsToday()
    {
        // Arrange: chapter unread, no activity today
        _progressRepository.GetByChapterAsync(TestUserId, "JHN", 1).Returns((ChapterProgress?)null);
        _progressRepository.GetAllByUserAsync(TestUserId).Returns(new List<ChapterProgress>());
        _activityRepository.GetByDateAsync(TestUserId, Arg.Any<DateOnly>()).Returns((ReadingActivity?)null);

        // Act
        await _service.ToggleChapterAsync(new ToggleChapterDto("JHN", 1));

        // Assert: a new activity row is added with count 1
        await _activityRepository.Received(1).AddAsync(
            Arg.Is<ReadingActivity>(ra => ra.ChaptersRead == 1 && ra.UserId == TestUserId));
    }

    [Fact]
    public async Task ToggleChapterAsync_DeletesActivityRow_WhenCountReachesZero()
    {
        // Arrange: undoing a read, today's activity is at 1
        var existing = new ChapterProgress { Id = 5, Book = "JHN", Chapter = 1, UserId = TestUserId };
        _progressRepository.GetByChapterAsync(TestUserId, "JHN", 1).Returns(existing);
        var activity = new ReadingActivity { Id = 3, ChaptersRead = 1, UserId = TestUserId };
        _activityRepository.GetByDateAsync(TestUserId, Arg.Any<DateOnly>()).Returns(activity);

        // Act
        await _service.ToggleChapterAsync(new ToggleChapterDto("JHN", 1));

        // Assert: the activity row is deleted, not left at zero
        await _activityRepository.Received(1).DeleteAsync(activity);
    }

    [Fact]
    public async Task GetStatsAsync_ReturnsReadCountAndPercent()
    {
        // Arrange: two chapters read
        _progressRepository.GetAllByUserAsync(TestUserId).Returns(new List<ChapterProgress>
        {
            new() { Book = "JHN", Chapter = 1, UserId = TestUserId },
            new() { Book = "JHN", Chapter = 2, UserId = TestUserId },
        });

        // Act
        var stats = await _service.GetStatsAsync();

        // Assert
        Assert.Equal(2, stats.ChaptersRead);
        Assert.Equal(1189, stats.TotalChapters);
    }

    [Fact]
    public async Task MarkBookReadAsync_AddsOnlyUnreadChapters()
    {
        // Arrange: chapter 1 already read, chapter 2 not
        _progressRepository.GetByChapterAsync(TestUserId, "JHN", 1)
            .Returns(new ChapterProgress { Book = "JHN", Chapter = 1, UserId = TestUserId });
        _progressRepository.GetByChapterAsync(TestUserId, "JHN", 2)
            .Returns((ChapterProgress?)null);
        _progressRepository.GetAllByUserAsync(TestUserId).Returns(new List<ChapterProgress>());
        _activityRepository.GetByDateAsync(TestUserId, Arg.Any<DateOnly>()).Returns((ReadingActivity?)null);

        // Act
        await _service.MarkBookReadAsync(new MarkBookReadDto("JHN", new[] { 1, 2 }));

        // Assert: only chapter 2 is added
        await _progressRepository.Received(1).AddAsync(
            Arg.Is<ChapterProgress>(cp => cp.Chapter == 2));
        await _progressRepository.DidNotReceive().AddAsync(
            Arg.Is<ChapterProgress>(cp => cp.Chapter == 1));
    }

    [Fact]
    public async Task MarkBookReadAsync_BumpsActivityOnceForNewChapters()
    {
        // Arrange: both chapters unread
        _progressRepository.GetByChapterAsync(TestUserId, "JHN", Arg.Any<int>())
            .Returns((ChapterProgress?)null);
        _progressRepository.GetAllByUserAsync(TestUserId).Returns(new List<ChapterProgress>());
        _activityRepository.GetByDateAsync(TestUserId, Arg.Any<DateOnly>()).Returns((ReadingActivity?)null);

        // Act
        await _service.MarkBookReadAsync(new MarkBookReadDto("JHN", new[] { 1, 2 }));

        // Assert: one activity row created with count 2
        await _activityRepository.Received(1).AddAsync(
            Arg.Is<ReadingActivity>(ra => ra.ChaptersRead == 2));
    }

    [Fact]
    public async Task MarkAlreadyReadAsync_AddsProgressWithoutTouchingActivity()
    {
        // Arrange: chapter unread
        _progressRepository.GetByChapterAsync(TestUserId, "GEN", 1).Returns((ChapterProgress?)null);
        _progressRepository.GetAllByUserAsync(TestUserId).Returns(new List<ChapterProgress>());

        // Act
        await _service.MarkAlreadyReadAsync(new MarkBookReadDto("GEN", new[] { 1 }));

        // Assert: progress added, but no activity row created or updated
        await _progressRepository.Received(1).AddAsync(Arg.Is<ChapterProgress>(cp => cp.Chapter == 1));
        await _activityRepository.DidNotReceive().AddAsync(Arg.Any<ReadingActivity>());
        await _activityRepository.DidNotReceive().UpdateAsync(Arg.Any<ReadingActivity>());
    }

    [Fact]
    public async Task GetFullStatsAsync_CountsCompletedBooksAndChapters()
    {
        // Arrange: all of Jude (1 chapter) read, and 2 of Genesis's 50
        _progressRepository.GetAllByUserAsync(TestUserId).Returns(new List<ChapterProgress>
        {
            new() { Book = "JUD", Chapter = 1, UserId = TestUserId },
            new() { Book = "GEN", Chapter = 1, UserId = TestUserId },
            new() { Book = "GEN", Chapter = 2, UserId = TestUserId },
        });

        // Act
        var stats = await _service.GetFullStatsAsync();

        // Assert: Jude counts as a completed NT book; Genesis is not complete
        Assert.Equal(1, stats.NewTestament.BooksRead);
        Assert.Equal(2, stats.OldTestament.ChaptersRead);
        Assert.Equal(0, stats.OldTestament.BooksRead);
        Assert.Equal(1189, stats.WholeBible.TotalChapters);
        Assert.Equal(66, stats.WholeBible.TotalBooks);
    }
}