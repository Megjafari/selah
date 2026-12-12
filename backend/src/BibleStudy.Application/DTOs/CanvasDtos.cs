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

// A graph to draw on a canvas: things (people, places, ideas) and how they
// relate. Positions are worked out by the server.
// Shape: rectangle, ellipse or diamond. Color: ink, brown, red, blue, green or gold.
public record GraphNodeDto(string Id, string Label, string? Shape = null, string? Color = null);
// Style: solid, dashed or dotted.
public record GraphEdgeDto(string From, string To, string? Label = null, string? Style = null);
// Layout: force (a web), tree (top to bottom) or flow (left to right).
public record DrawGraphDto(
    IReadOnlyList<GraphNodeDto>? Nodes,
    IReadOnlyList<GraphEdgeDto>? Edges = null,
    string? Layout = null,
    string? Title = null);
