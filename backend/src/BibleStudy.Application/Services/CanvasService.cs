using System.Text.Json;
using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.Services;

// Free-form elements on a board's canvas: shapes, text, pen strokes and arrows.
public class CanvasService : ICanvasService
{
    public const int MaxChangesPerSave = 500;
    public const int MaxElementsPerBoard = 5000;
    public const int MaxDataLength = 20_000;
    public const double MaxCoordinate = 1_000_000;
    public const double MaxSize = 100_000;

    private readonly ICanvasElementRepository _elements;
    private readonly IBoardRepository _boards;
    private readonly ICurrentUser _currentUser;

    public CanvasService(ICanvasElementRepository elements, IBoardRepository boards, ICurrentUser currentUser)
    {
        _elements = elements;
        _boards = boards;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<CanvasElementDto>> GetElementsAsync(int boardId)
    {
        await EnsureOwnedBoardAsync(boardId);
        var elements = await _elements.GetByBoardAsync(boardId);
        return elements.OrderBy(e => e.Z).Select(ToDto).ToList();
    }

    public async Task SaveElementsAsync(int boardId, SaveCanvasElementsDto dto)
    {
        await EnsureOwnedBoardAsync(boardId);

        var upserts = dto.Upserts ?? [];
        var deletes = dto.Deletes ?? [];
        if (upserts.Count + deletes.Count == 0)
            return;
        if (upserts.Count > MaxChangesPerSave || deletes.Count > MaxChangesPerSave)
            throw new ArgumentException($"At most {MaxChangesPerSave} elements can be saved or deleted at once.");

        var upsertIds = upserts.Select(e => e.Id).ToList();
        if (upsertIds.Any(id => id == Guid.Empty))
            throw new ArgumentException("Every element needs an id.");
        if (upsertIds.Distinct().Count() != upsertIds.Count)
            throw new ArgumentException("Each element can only be saved once per request.");
        if (deletes.Any(upsertIds.Contains))
            throw new ArgumentException("An element cannot be saved and deleted in the same request.");

        foreach (var element in upserts)
            Validate(element);

        var touched = upsertIds.Concat(deletes).Distinct().ToList();
        var existing = (await _elements.GetByIdsAsync(touched)).ToDictionary(e => e.Id);

        // Ids from another board are refused without saying whether they exist.
        if (existing.Values.Any(e => e.BoardId != boardId))
            throw new NotFoundException("One or more elements were not found on this board.");

        var created = upserts.Count(e => !existing.ContainsKey(e.Id));
        var removed = deletes.Count(existing.ContainsKey);
        if (created > 0 && await _elements.CountAsync(boardId) + created - removed > MaxElementsPerBoard)
            throw new ArgumentException($"A board can hold at most {MaxElementsPerBoard} drawn elements.");

        var now = DateTime.UtcNow;
        foreach (var change in upserts)
        {
            if (existing.TryGetValue(change.Id, out var element))
            {
                Apply(element, change);
                element.UpdatedAt = now;
            }
            else
            {
                element = new CanvasElement { Id = change.Id, BoardId = boardId, CreatedAt = now };
                Apply(element, change);
                _elements.Add(element);
            }
        }

        // Deleting an element that is already gone is fine (e.g. made and
        // removed again before it was ever saved).
        foreach (var id in deletes)
        {
            if (existing.TryGetValue(id, out var element))
                _elements.Remove(element);
        }

        await _elements.SaveChangesAsync();
    }

    public const int MaxLabelLength = 200;
    private const double NodeHeight = 64;
    // Space between the graph and what is already on the canvas, and
    // between an arrow's end and its box.
    private const double Margin = 200;
    private const double ArrowGap = 6;
    private static readonly string[] Shapes = ["rectangle", "ellipse", "diamond"];
    private static readonly string[] Colors = ["ink", "brown", "red", "blue", "green", "gold"];
    private static readonly string[] LineStyles = ["solid", "dashed", "dotted"];
    private static readonly string[] Layouts = ["force", "tree", "flow"];

    // Draws the graph as shapes joined by fastened arrows, under an optional
    // title, to the right of what is already on the canvas.
    public async Task<IReadOnlyList<CanvasElementDto>> DrawGraphAsync(int boardId, DrawGraphDto dto)
    {
        await EnsureOwnedBoardAsync(boardId);

        var nodes = dto.Nodes ?? [];
        var edges = dto.Edges ?? [];
        var title = dto.Title?.Trim() ?? "";
        if (nodes.Count == 0)
            throw new ArgumentException("A graph needs at least one node.");
        if (nodes.Count + edges.Count + 1 > MaxChangesPerSave)
            throw new ArgumentException($"A graph can have at most {MaxChangesPerSave - 1} nodes and edges together.");
        CheckOneOf(dto.Layout, Layouts, "layout");
        CheckLabel(title, required: false);
        var index = new Dictionary<string, int>();
        foreach (var node in nodes)
        {
            if (string.IsNullOrWhiteSpace(node.Id) || !index.TryAdd(node.Id, index.Count))
                throw new ArgumentException("Every node needs its own id.");
            CheckLabel(node.Label, required: true);
            CheckOneOf(node.Shape, Shapes, "shape");
            CheckOneOf(node.Color, Colors, "color");
        }
        foreach (var edge in edges)
        {
            if (!index.ContainsKey(edge.From ?? "") || !index.ContainsKey(edge.To ?? ""))
                throw new ArgumentException("Every edge must join two of the graph's nodes.");
            if (edge.From == edge.To)
                throw new ArgumentException("An edge must join two different nodes.");
            CheckLabel(edge.Label, required: false);
            CheckOneOf(edge.Style, LineStyles, "edge style");
        }

        var shapes = nodes.Select(n => n.Shape ?? "rectangle").ToList();
        var sizes = nodes.Select((n, i) => NodeSize(n.Label.Trim(), shapes[i])).ToList();
        var pairs = edges.Select(e => (index[e.From], index[e.To])).ToList();
        var maxW = sizes.Max(s => s.Width);
        var maxH = sizes.Max(s => s.Height);
        var centres = dto.Layout switch
        {
            // Rows top to bottom; room between rows for arrow labels.
            "tree" => GraphLayout.Layer(nodes.Count, pairs).Select(p => (p.Slot * (maxW + 60), p.Layer * (maxH + 110.0))).ToArray(),
            // Columns left to right.
            "flow" => GraphLayout.Layer(nodes.Count, pairs).Select(p => (p.Layer * (maxW + 160.0), p.Slot * (maxH + 60))).ToArray(),
            _ => GraphLayout.Place(nodes.Count, pairs, maxW + 120),
        };

        var existing = await _elements.GetByBoardAsync(boardId);
        var originX = existing.Count > 0 ? existing.Max(e => e.X + e.Width) + Margin : 0;
        var originY = existing.Count > 0 ? existing.Min(e => e.Y) : 0;
        var z = existing.Count > 0 ? existing.Max(e => e.Z) : 0;
        var minX = centres.Select((c, i) => c.Item1 - sizes[i].Width / 2).Min();
        var minY = centres.Select((c, i) => c.Item2 - sizes[i].Height / 2).Min();
        var graphWidth = centres.Select((c, i) => c.Item1 + sizes[i].Width / 2).Max() - minX;

        var created = new List<CanvasElementDto>();
        if (title.Length > 0)
        {
            // Title text is the canvas's xl size: 38px, lines 1.4 apart.
            var width = Math.Max(graphWidth, Math.Min(title.Length * 21 + 8, 1200));
            var lines = Math.Ceiling(title.Length * 21 / width);
            var height = Math.Round(lines * 54, 1);
            created.Add(new CanvasElementDto(
                Guid.NewGuid(), CanvasElementType.Text, originX, originY, Math.Round(width, 1), height, ++z,
                JsonSerializer.SerializeToElement(new { text = title, fontSize = "xl" }, ElementJson)));
            originY += height + 40;
        }

        var boxes = nodes.Select((node, i) => new CanvasElementDto(
            Guid.NewGuid(),
            Enum.Parse<CanvasElementType>(shapes[i], ignoreCase: true),
            Math.Round(originX + centres[i].Item1 - sizes[i].Width / 2 - minX, 1),
            Math.Round(originY + centres[i].Item2 - sizes[i].Height / 2 - minY, 1),
            sizes[i].Width,
            sizes[i].Height,
            ++z,
            JsonSerializer.SerializeToElement(
                node.Color is null
                    ? new Dictionary<string, string> { ["text"] = node.Label.Trim() }
                    : new Dictionary<string, string> { ["text"] = node.Label.Trim(), ["stroke"] = node.Color, ["fill"] = node.Color },
                ElementJson))).ToList();

        var arrows = edges.Select(edge =>
        {
            var from = boxes[index[edge.From]];
            var to = boxes[index[edge.To]];
            var start = EdgePoint(from, Centre(to));
            var end = EdgePoint(to, Centre(from));
            var x = Math.Round(Math.Min(start.X, end.X), 1);
            var y = Math.Round(Math.Min(start.Y, end.Y), 1);
            var data = new
            {
                text = edge.Label?.Trim() ?? "",
                from = from.Id,
                to = to.Id,
                points = new[] { start.X - x, start.Y - y, end.X - x, end.Y - y }.Select(n => Math.Round(n, 1)),
                strokeStyle = edge.Style ?? "solid",
            };
            return new CanvasElementDto(
                Guid.NewGuid(),
                CanvasElementType.Arrow,
                x,
                y,
                Math.Max(1, Math.Round(Math.Abs(end.X - start.X), 1)),
                Math.Max(1, Math.Round(Math.Abs(end.Y - start.Y), 1)),
                ++z,
                JsonSerializer.SerializeToElement(data, ElementJson));
        }).ToList();

        created.AddRange(boxes);
        created.AddRange(arrows);
        await SaveElementsAsync(boardId, new SaveCanvasElementsDto(created));
        return created;
    }

    // Style the canvas uses for new elements; it fills in the rest itself.
    private static readonly JsonSerializerOptions ElementJson = new(JsonSerializerDefaults.Web);

    private static void CheckLabel(string? label, bool required)
    {
        if (required && string.IsNullOrWhiteSpace(label))
            throw new ArgumentException("Every node needs a label.");
        if (label?.Length > MaxLabelLength)
            throw new ArgumentException($"Labels can be at most {MaxLabelLength} characters.");
    }

    private static void CheckOneOf(string? value, string[] allowed, string what)
    {
        if (value is not null && !allowed.Contains(value))
            throw new ArgumentException($"Unknown {what} '{value}': use {string.Join(", ", allowed)}.");
    }

    // Wide enough for a short line; longer lines wrap, and a label can have
    // several lines (a name, then a verse). Ellipses and diamonds need more
    // room around the same text.
    private static (double Width, double Height) NodeSize(string label, string shape)
    {
        var lines = label.Split('\n');
        var width = Math.Clamp(lines.Max(l => l.Trim().Length) * 10 + 48, 120, 280);
        var rows = lines.Sum(l => Math.Max(1, Math.Ceiling(l.Trim().Length * 10.0 / (width - 48))));
        var height = Math.Max(NodeHeight, rows * 26 + 32);
        var grow = shape switch { "ellipse" => 1.3, "diamond" => 1.6, _ => 1.0 };
        return (Math.Round(width * grow), Math.Round(height * grow));
    }

    private static (double X, double Y) Centre(CanvasElementDto e) => (e.X + e.Width / 2, e.Y + e.Height / 2);

    // Where a line from the shape's centre toward `toward` leaves its outline, plus a gap.
    private static (double X, double Y) EdgePoint(CanvasElementDto box, (double X, double Y) toward)
    {
        var (cx, cy) = Centre(box);
        var dx = toward.X - cx;
        var dy = toward.Y - cy;
        var length = Math.Sqrt(dx * dx + dy * dy);
        if (length < 1e-6)
            return (cx, cy);
        var (rx, ry) = (box.Width / 2, box.Height / 2);
        var t = box.Type switch
        {
            CanvasElementType.Ellipse => 1 / Math.Sqrt(dx * dx / (rx * rx) + dy * dy / (ry * ry)),
            CanvasElementType.Diamond => 1 / (Math.Abs(dx) / rx + Math.Abs(dy) / ry),
            _ => Math.Min(rx / Math.Max(Math.Abs(dx), 1e-9), ry / Math.Max(Math.Abs(dy), 1e-9)),
        };
        var gap = ArrowGap / length;
        return (cx + dx * (t + gap), cy + dy * (t + gap));
    }

    private async Task EnsureOwnedBoardAsync(int boardId)
    {
        var board = await _boards.GetByIdAsync(boardId);
        if (board is null || board.UserId != _currentUser.UserId)
            throw new NotFoundException($"Board with id {boardId} was not found.");
    }

    private static void Validate(CanvasElementDto e)
    {
        if (!Enum.IsDefined(e.Type))
            throw new ArgumentException("Unknown element type.");
        if (!IsCoordinate(e.X) || !IsCoordinate(e.Y))
            throw new ArgumentException("Element positions must be finite numbers within the canvas.");
        if (!IsSize(e.Width) || !IsSize(e.Height))
            throw new ArgumentException($"Element sizes must be between 1 and {MaxSize}.");
        if (Math.Abs((long)e.Z) > MaxCoordinate)
            throw new ArgumentException("Element order is out of range.");
        if (e.Data.ValueKind != JsonValueKind.Object)
            throw new ArgumentException("Element data must be a JSON object.");
        if (e.Data.GetRawText().Length > MaxDataLength)
            throw new ArgumentException($"Element data can be at most {MaxDataLength} characters.");
    }

    private static bool IsCoordinate(double value) => double.IsFinite(value) && Math.Abs(value) <= MaxCoordinate;

    private static bool IsSize(double value) => double.IsFinite(value) && value >= 1 && value <= MaxSize;

    private static void Apply(CanvasElement element, CanvasElementDto dto)
    {
        element.Type = dto.Type;
        element.X = Math.Round(dto.X, 1);
        element.Y = Math.Round(dto.Y, 1);
        element.Width = Math.Round(dto.Width, 1);
        element.Height = Math.Round(dto.Height, 1);
        element.Z = dto.Z;
        element.Data = dto.Data.GetRawText();
    }

    private static CanvasElementDto ToDto(CanvasElement e)
    {
        using var doc = JsonDocument.Parse(e.Data);
        return new CanvasElementDto(e.Id, e.Type, e.X, e.Y, e.Width, e.Height, e.Z, doc.RootElement.Clone());
    }
}
