using System.Text.Json;
using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Application.Services;
using BibleStudy.Domain.Entities;
using NSubstitute;

namespace BibleStudy.Tests;

public class CanvasServiceTests
{
    private readonly ICanvasElementRepository _elements;
    private readonly IBoardRepository _boards;
    private readonly CanvasService _service;
    private const int TestUserId = 1;
    private const int BoardId = 3;

    public CanvasServiceTests()
    {
        _elements = Substitute.For<ICanvasElementRepository>();
        _boards = Substitute.For<IBoardRepository>();
        var currentUser = Substitute.For<ICurrentUser>();
        currentUser.UserId.Returns(TestUserId);
        _boards.GetByIdAsync(BoardId).Returns(new Board { Id = BoardId, UserId = TestUserId });
        _boards.GetByIdAsync(9).Returns(new Board { Id = 9, UserId = 2 });
        _elements.GetByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>()).Returns([]);
        _service = new CanvasService(_elements, _boards, currentUser);
    }

    private static JsonElement Json(string json)
    {
        using var doc = JsonDocument.Parse(json);
        return doc.RootElement.Clone();
    }

    private static CanvasElementDto Rect(Guid? id = null, double x = 10, double w = 120, string data = "{\"stroke\":\"#333\"}")
        => new(id ?? Guid.NewGuid(), CanvasElementType.Rectangle, x, 20, w, 80, 1, Json(data));

    [Fact]
    public async Task GetElementsAsync_Throws_ForSomeoneElsesBoard()
    {
        await Assert.ThrowsAsync<NotFoundException>(() => _service.GetElementsAsync(9));
    }

    [Fact]
    public async Task GetElementsAsync_ReturnsElementsBottomToTop_WithTheirData()
    {
        _elements.GetByBoardAsync(BoardId).Returns([
            new CanvasElement { Id = Guid.NewGuid(), BoardId = BoardId, Type = CanvasElementType.Text, Z = 5, Width = 10, Height = 10, Data = "{\"text\":\"top\"}" },
            new CanvasElement { Id = Guid.NewGuid(), BoardId = BoardId, Type = CanvasElementType.Ellipse, Z = 1, Width = 10, Height = 10, Data = "{}" },
        ]);

        var result = await _service.GetElementsAsync(BoardId);

        Assert.Equal([CanvasElementType.Ellipse, CanvasElementType.Text], result.Select(e => e.Type));
        Assert.Equal("top", result[1].Data.GetProperty("text").GetString());
    }

    [Fact]
    public async Task SaveElementsAsync_AddsNewElements_AndUpdatesExistingOnes()
    {
        var existingId = Guid.NewGuid();
        var existing = new CanvasElement { Id = existingId, BoardId = BoardId, Type = CanvasElementType.Rectangle, Data = "{}" };
        _elements.GetByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>()).Returns([existing]);
        var newId = Guid.NewGuid();

        await _service.SaveElementsAsync(BoardId, new SaveCanvasElementsDto(
            [Rect(existingId, x: 55.55), Rect(newId)]));

        Assert.Equal(55.6, existing.X);
        Assert.Equal("{\"stroke\":\"#333\"}", existing.Data);
        Assert.NotNull(existing.UpdatedAt);
        _elements.Received(1).Add(Arg.Is<CanvasElement>(e => e.Id == newId && e.BoardId == BoardId));
        await _elements.Received(1).SaveChangesAsync();
    }

    [Fact]
    public async Task SaveElementsAsync_DeletesElements_AndIgnoresOnesAlreadyGone()
    {
        var id = Guid.NewGuid();
        var existing = new CanvasElement { Id = id, BoardId = BoardId, Data = "{}" };
        _elements.GetByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>()).Returns([existing]);

        await _service.SaveElementsAsync(BoardId, new SaveCanvasElementsDto(Deletes: [id, Guid.NewGuid()]));

        _elements.Received(1).Remove(existing);
        await _elements.Received(1).SaveChangesAsync();
    }

    [Fact]
    public async Task SaveElementsAsync_RefusesElementsFromAnotherBoard()
    {
        var id = Guid.NewGuid();
        _elements.GetByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>())
            .Returns([new CanvasElement { Id = id, BoardId = 99, Data = "{}" }]);

        await Assert.ThrowsAsync<NotFoundException>(
            () => _service.SaveElementsAsync(BoardId, new SaveCanvasElementsDto(Deletes: [id])));
        await _elements.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task SaveElementsAsync_Throws_ForSomeoneElsesBoard()
    {
        await Assert.ThrowsAsync<NotFoundException>(
            () => _service.SaveElementsAsync(9, new SaveCanvasElementsDto([Rect()])));
    }

    [Theory]
    [InlineData(double.NaN, 100)]
    [InlineData(2_000_000, 100)]
    [InlineData(10, 0)]
    [InlineData(10, 200_000)]
    public async Task SaveElementsAsync_RejectsBadPositionsAndSizes(double x, double width)
    {
        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.SaveElementsAsync(BoardId, new SaveCanvasElementsDto([Rect(x: x, w: width)])));
    }

    [Theory]
    [InlineData("[]")]
    [InlineData("\"text\"")]
    public async Task SaveElementsAsync_RequiresDataToBeAnObject(string data)
    {
        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.SaveElementsAsync(BoardId, new SaveCanvasElementsDto([Rect(data: data)])));
    }

    [Fact]
    public async Task SaveElementsAsync_RejectsTooMuchData()
    {
        var data = $"{{\"text\":\"{new string('a', CanvasService.MaxDataLength)}\"}}";
        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.SaveElementsAsync(BoardId, new SaveCanvasElementsDto([Rect(data: data)])));
    }

    [Fact]
    public async Task SaveElementsAsync_RejectsDuplicateOrConflictingIds()
    {
        var id = Guid.NewGuid();
        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.SaveElementsAsync(BoardId, new SaveCanvasElementsDto([Rect(id), Rect(id)])));
        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.SaveElementsAsync(BoardId, new SaveCanvasElementsDto([Rect(id)], [id])));
        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.SaveElementsAsync(BoardId, new SaveCanvasElementsDto([Rect(Guid.Empty)])));
    }

    [Fact]
    public async Task SaveElementsAsync_AcceptsPenStrokes()
    {
        var id = Guid.NewGuid();
        var stroke = Rect(id, data: "{\"stroke\":\"red\",\"strokeWidth\":8,\"points\":[0,0,12.5,4,30,20]}")
            with
        { Type = CanvasElementType.Draw };

        await _service.SaveElementsAsync(BoardId, new SaveCanvasElementsDto([stroke]));

        _elements.Received(1).Add(Arg.Is<CanvasElement>(e => e.Id == id && e.Type == CanvasElementType.Draw));
    }

    [Fact]
    public async Task SaveElementsAsync_RejectsUnknownTypes()
    {
        var bad = Rect() with { Type = (CanvasElementType)42 };
        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.SaveElementsAsync(BoardId, new SaveCanvasElementsDto([bad])));
    }

    [Fact]
    public async Task SaveElementsAsync_CapsElementsPerBoard()
    {
        _elements.CountAsync(BoardId).Returns(CanvasService.MaxElementsPerBoard);

        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.SaveElementsAsync(BoardId, new SaveCanvasElementsDto([Rect()])));
    }

    [Fact]
    public async Task SaveElementsAsync_CapsChangesPerSave()
    {
        var many = Enumerable.Range(0, CanvasService.MaxChangesPerSave + 1).Select(_ => Rect()).ToList();
        await Assert.ThrowsAsync<ArgumentException>(
            () => _service.SaveElementsAsync(BoardId, new SaveCanvasElementsDto(many)));
    }

    [Fact]
    public async Task SaveElementsAsync_DoesNothing_WhenEmpty()
    {
        await _service.SaveElementsAsync(BoardId, new SaveCanvasElementsDto());
        await _elements.DidNotReceive().SaveChangesAsync();
    }

    private static DrawGraphDto Family() => new(
        [new("jakob", "Jakob"), new("josef", "Josef"), new("benjamin", "Benjamin"), new("rakel", "Rakel")],
        [new("jakob", "josef", "far till"), new("jakob", "benjamin", "far till"), new("rakel", "josef", "mor till")]);

    [Fact]
    public async Task DrawGraphAsync_DrawsBoxesAndFastenedArrows_WithoutOverlap()
    {
        _elements.GetByBoardAsync(BoardId).Returns([]);

        var result = await _service.DrawGraphAsync(BoardId, Family());

        var boxes = result.Where(e => e.Type == CanvasElementType.Rectangle).ToList();
        var arrows = result.Where(e => e.Type == CanvasElementType.Arrow).ToList();
        Assert.Equal(["Jakob", "Josef", "Benjamin", "Rakel"], boxes.Select(b => b.Data.GetProperty("text").GetString()));
        Assert.Equal(3, arrows.Count);
        Assert.Equal(boxes[0].Id.ToString(), arrows[0].Data.GetProperty("from").GetString());
        Assert.Equal(boxes[1].Id.ToString(), arrows[0].Data.GetProperty("to").GetString());
        Assert.Equal("far till", arrows[0].Data.GetProperty("text").GetString());
        foreach (var a in boxes)
            foreach (var b in boxes.Where(b => b != a))
                Assert.False(a.X < b.X + b.Width && b.X < a.X + a.Width && a.Y < b.Y + b.Height && b.Y < a.Y + a.Height);
        _elements.Received(7).Add(Arg.Any<CanvasElement>());
    }

    [Fact]
    public async Task DrawGraphAsync_PlacesTheGraphRightOfWhatIsThere()
    {
        _elements.GetByBoardAsync(BoardId).Returns([
            new CanvasElement { Id = Guid.NewGuid(), BoardId = BoardId, X = 0, Y = 50, Width = 500, Height = 100, Z = 9, Data = "{}" },
        ]);

        var result = await _service.DrawGraphAsync(BoardId, Family());

        Assert.Equal(700, result.Min(e => e.X), 0.5);
        Assert.All(result, e => Assert.True(e.Y >= 50 && e.Z > 9));
    }

    [Theory]
    [InlineData("[]", "[]")]
    [InlineData("[{\"id\":\"a\",\"label\":\"A\"},{\"id\":\"a\",\"label\":\"B\"}]", "[]")]
    [InlineData("[{\"id\":\"a\",\"label\":\" \"}]", "[]")]
    [InlineData("[{\"id\":\"a\",\"label\":\"A\"}]", "[{\"from\":\"a\",\"to\":\"b\"}]")]
    [InlineData("[{\"id\":\"a\",\"label\":\"A\"}]", "[{\"from\":\"a\",\"to\":\"a\"}]")]
    [InlineData("[{\"id\":\"a\",\"label\":\"A\",\"shape\":\"star\"}]", "[]")]
    [InlineData("[{\"id\":\"a\",\"label\":\"A\",\"color\":\"pink\"}]", "[]")]
    public async Task DrawGraphAsync_RefusesBadGraphs(string nodes, string edges)
    {
        var web = new JsonSerializerOptions(JsonSerializerDefaults.Web);
        var dto = new DrawGraphDto(
            JsonSerializer.Deserialize<List<GraphNodeDto>>(nodes, web),
            JsonSerializer.Deserialize<List<GraphEdgeDto>>(edges, web));

        await Assert.ThrowsAsync<ArgumentException>(() => _service.DrawGraphAsync(BoardId, dto));
        await _elements.DidNotReceive().SaveChangesAsync();
    }

    [Fact]
    public async Task DrawGraphAsync_Throws_ForSomeoneElsesBoard()
    {
        await Assert.ThrowsAsync<NotFoundException>(() => _service.DrawGraphAsync(9, Family()));
    }

    [Fact]
    public async Task DrawGraphAsync_KeepsBoxesApart_OnALargerMap()
    {
        _elements.GetByBoardAsync(BoardId).Returns([]);
        var nodes = Enumerable.Range(0, 30).Select(i => new GraphNodeDto($"n{i}", $"Person with a longer name {i}")).ToList();
        // Three families, each a parent with children, and a few marriages between them.
        var edges = Enumerable.Range(1, 29).Where(i => i % 10 != 0).Select(i => new GraphEdgeDto($"n{i / 10 * 10}", $"n{i}"))
            .Concat([new("n0", "n10"), new("n10", "n20"), new("n5", "n15")]).ToList();

        var result = await _service.DrawGraphAsync(BoardId, new DrawGraphDto(nodes, edges));

        var boxes = result.Where(e => e.Type == CanvasElementType.Rectangle).ToList();
        foreach (var a in boxes)
            foreach (var b in boxes.Where(b => b != a))
                Assert.False(a.X < b.X + b.Width && b.X < a.X + a.Width && a.Y < b.Y + b.Height && b.Y < a.Y + a.Height);
    }

    [Fact]
    public async Task DrawGraphAsync_Tree_PutsChildrenBelowParents_UnderATitle()
    {
        _elements.GetByBoardAsync(BoardId).Returns([]);
        var dto = Family() with { Layout = "tree", Title = "Jakobs familj" };

        var result = await _service.DrawGraphAsync(BoardId, dto);

        var title = Assert.Single(result, e => e.Type == CanvasElementType.Text);
        Assert.Equal("Jakobs familj", title.Data.GetProperty("text").GetString());
        var box = result.Where(e => e.Type == CanvasElementType.Rectangle)
            .ToDictionary(e => e.Data.GetProperty("text").GetString()!);
        Assert.True(box["Josef"].Y > box["Jakob"].Y + box["Jakob"].Height);
        Assert.Equal(box["Josef"].Y, box["Benjamin"].Y);
        Assert.Equal(box["Jakob"].Y, box["Rakel"].Y);
        Assert.All(box.Values, b => Assert.True(b.Y > title.Y + title.Height));
    }

    [Fact]
    public async Task DrawGraphAsync_Flow_GoesLeftToRight_AndSurvivesCycles()
    {
        _elements.GetByBoardAsync(BoardId).Returns([]);
        var dto = new DrawGraphDto(
            [new("a", "Ur"), new("b", "Haran"), new("c", "Kanaan")],
            [new("a", "b"), new("b", "c"), new("c", "a")],
            Layout: "flow");

        var result = await _service.DrawGraphAsync(BoardId, dto);

        var boxes = result.Where(e => e.Type == CanvasElementType.Rectangle).ToList();
        Assert.True(boxes[0].X < boxes[1].X && boxes[1].X < boxes[2].X);
    }

    [Fact]
    public async Task DrawGraphAsync_UsesShapesColoursAndLineStyles()
    {
        _elements.GetByBoardAsync(BoardId).Returns([]);
        var dto = new DrawGraphDto(
            [new("a", "Jerusalem", "ellipse", "gold"), new("b", "Babel", "diamond")],
            [new("a", "b", "bortförd till", "dashed")]);

        var result = await _service.DrawGraphAsync(BoardId, dto);

        var city = Assert.Single(result, e => e.Type == CanvasElementType.Ellipse);
        Assert.Equal("gold", city.Data.GetProperty("fill").GetString());
        Assert.Single(result, e => e.Type == CanvasElementType.Diamond);
        Assert.Equal("dashed", Assert.Single(result, e => e.Type == CanvasElementType.Arrow).Data.GetProperty("strokeStyle").GetString());
    }
}
