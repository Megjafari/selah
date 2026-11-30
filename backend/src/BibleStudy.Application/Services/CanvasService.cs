using System.Text.Json;
using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.Services;

// Free-form elements on a board's canvas: shapes and text for now.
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
