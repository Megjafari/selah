using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Application.Services;
using BibleStudy.Domain.Entities;
using NSubstitute;

namespace BibleStudy.Tests;

public class ReadingServiceTests
{
    private readonly IReadingRepository _readings = Substitute.For<IReadingRepository>();
    private readonly IPlanRepository _plans = Substitute.For<IPlanRepository>();
    private readonly IReadingProgressService _progress = Substitute.For<IReadingProgressService>();
    private readonly ReadingService _service;

    public ReadingServiceTests()
    {
        var user = Substitute.For<ICurrentUser>();
        user.UserId.Returns(1);
        _service = new ReadingService(_readings, _plans, _progress, user);
        _plans.GetByIdAsync(10).Returns(new Plan { Id = 10, UserId = 1 });
        _plans.GetByIdAsync(20).Returns(new Plan { Id = 20, UserId = 2 });
    }

    [Fact]
    public async Task ToggleReadAsync_ChecksOffAndCountsTheChaptersAsRead()
    {
        var reading = new Reading { Id = 5, PlanId = 10, Book = "GEN", StartChapter = 4, EndChapter = 6 };
        _readings.GetByIdAsync(5).Returns(reading);

        await _service.ToggleReadAsync(5);

        Assert.True(reading.IsRead);
        Assert.NotNull(reading.ReadAt);
        await _progress.Received(1).MarkBookReadAsync(Arg.Is<MarkBookReadDto>(d =>
            d.Book == "GEN" && d.Chapters.SequenceEqual(new[] { 4, 5, 6 })));
    }

    [Fact]
    public async Task ToggleReadAsync_UncheckingLeavesTheChaptersRead()
    {
        var reading = new Reading { Id = 5, PlanId = 10, Book = "GEN", StartChapter = 1, EndChapter = 1, IsRead = true };
        _readings.GetByIdAsync(5).Returns(reading);

        await _service.ToggleReadAsync(5);

        Assert.False(reading.IsRead);
        Assert.Null(reading.ReadAt);
        await _progress.DidNotReceive().MarkBookReadAsync(Arg.Any<MarkBookReadDto>());
    }

    [Fact]
    public async Task AnotherUsersReadings_AreNotFound()
    {
        _readings.GetByIdAsync(6).Returns(new Reading { Id = 6, PlanId = 20 });

        await Assert.ThrowsAsync<NotFoundException>(() => _service.ToggleReadAsync(6));
        await Assert.ThrowsAsync<NotFoundException>(() => _service.DeleteAsync(6));
        await Assert.ThrowsAsync<NotFoundException>(() => _service.GetByPlanIdAsync(20));
        await Assert.ThrowsAsync<NotFoundException>(() =>
            _service.CreateAsync(new CreateReadingDto(20, "GEN", 1, 1, 1)));
        await _readings.DidNotReceive().UpdateAsync(Arg.Any<Reading>());
        await _readings.DidNotReceive().DeleteAsync(Arg.Any<Reading>());
    }

    [Fact]
    public async Task GetByPlanIdAsync_ListsTheReadingsByDay()
    {
        _readings.GetByPlanIdAsync(10).Returns(new List<Reading>
        {
            new() { Id = 3, PlanId = 10, DayNumber = 2 },
            new() { Id = 1, PlanId = 10, DayNumber = 1 },
            new() { Id = 2, PlanId = 10, DayNumber = 1 },
        });

        var result = await _service.GetByPlanIdAsync(10);

        Assert.Equal([1, 2, 3], result.Select(r => r.Id));
    }
}
