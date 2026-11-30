using System.Text.Json;
using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.DTOs;

// Data: the element's style and content as a JSON object, owned by the client.
public record CanvasElementDto(
    Guid Id,
    CanvasElementType Type,
    double X,
    double Y,
    double Width,
    double Height,
    int Z,
    JsonElement Data);

// Elements to create or replace, and ids to delete, in one save.
public record SaveCanvasElementsDto(
    IReadOnlyList<CanvasElementDto>? Upserts = null,
    IReadOnlyList<Guid>? Deletes = null);
