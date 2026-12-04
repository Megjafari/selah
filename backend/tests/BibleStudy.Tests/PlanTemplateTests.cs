using BibleStudy.Application.Bible;
using BibleStudy.Application.DTOs;
using BibleStudy.Application.Interfaces;
using BibleStudy.Application.Services;
using BibleStudy.Domain.Entities;
using NSubstitute;

namespace BibleStudy.Tests;

public class PlanTemplateTests
{
    [Theory]
    [InlineData("bible-year", 365, 1189)]
    [InlineData("nt-90", 90, 260)]
    [InlineData("gospels-30", 30, 89)]
    [InlineData("paul-30", 30, 87)]
    [InlineData("psalms-30", 30, 150)]
    [InlineData("proverbs-31", 31, 31)]
    public void Build_ReadsEveryChapterOnce_WithSomethingEveryDay(string id, int days, int chapters)
    {
        var template = PlanTemplates.Find(id)!;

        var readings = PlanTemplates.Build(template);

        Assert.Equal(chapters, PlanTemplates.ChapterCount(template));
        Assert.Equal(Enumerable.Range(1, days), readings.Select(r => r.DayNumber).Distinct());
        var read = readings
            .SelectMany(r => Enumerable.Range(r.StartChapter, r.EndChapter - r.StartChapter + 1)
                .Select(c => $"{r.Book}.{c}"))
            .ToList();
        Assert.Equal(chapters, read.Count);
        Assert.Equal(chapters, read.Distinct().Count());
    }

    [Fact]
    public void Build_SplitsADayThatCrossesIntoTheNextBook()
    {
        var readings = PlanTemplates.Build(PlanTemplates.Find("gospels-30")!);

        // 89 chapters over 30 days: day 10 reads Matthew 27–28 and Mark 1.
        var day10 = readings.Where(r => r.DayNumber == 10).ToList();
        Assert.Equal(
            [new PlannedReading(10, "MAT", 27, 28), new PlannedReading(10, "MRK", 1, 1)],
            day10);
    }

    [Fact]
    public async Task CreateFromTemplateAsync_SavesThePlanWithAllItsReadings()
    {
        var repository = Substitute.For<IPlanRepository>();
        var user = Substitute.For<ICurrentUser>();
        user.UserId.Returns(7);
        repository.AddAsync(Arg.Any<Plan>()).Returns(c => c.Arg<Plan>());
        var service = new PlanService(repository, user);

        var plan = await service.CreateFromTemplateAsync(
            new CreatePlanFromTemplateDto("psalms-30", new DateTime(2026, 12, 4, 15, 30, 0)));

        Assert.Equal("Psalms in a month", plan.Title);
        Assert.Equal(new DateTime(2026, 12, 4), plan.StartDate);
        await repository.Received(1).AddAsync(Arg.Is<Plan>(p =>
            p.UserId == 7 && p.Readings.Count == 30 && p.Readings.All(r => !r.IsRead)));
    }

    [Fact]
    public async Task CreateFromTemplateAsync_RejectsAnUnknownTemplate()
    {
        var service = new PlanService(Substitute.For<IPlanRepository>(), Substitute.For<ICurrentUser>());

        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.CreateFromTemplateAsync(new CreatePlanFromTemplateDto("nope", DateTime.UtcNow)));
    }
}
