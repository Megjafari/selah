// Free-form elements drawn on a board's canvas (shapes, text and pen
// strokes), next to
// the note cards. Elements are immutable: every change makes a new object,
// so undo, redo and "what changed since the last save" are cheap to work out.

export type ElementType = 'text' | 'rectangle' | 'ellipse' | 'diamond' | 'draw' | 'arrow';
export type StrokeStyle = 'solid' | 'dashed' | 'dotted';
export type FontSize = 'sm' | 'md' | 'lg' | 'xl';
export type TextAlign = 'left' | 'center' | 'right';
export type StrokeWidth = 1 | 2 | 4 | 8 | 16;

// Colours are stored by name so they follow the light or dark theme.
export type ColorName = 'ink' | 'brown' | 'red' | 'blue' | 'green' | 'gold';
export type FillName = 'none' | ColorName;

export interface ElementStyle {
  stroke: ColorName;
  fill: FillName;
  // Shapes use 1, 2 or 4; the pen also 8 and 16.
  strokeWidth: StrokeWidth;
  strokeStyle: StrokeStyle;
  fontSize: FontSize;
  // Unset: text boxes are left-aligned, text in a shape is centred.
  textAlign?: TextAlign;
}

export interface ElementData extends ElementStyle {
  text: string;
  // Exact text size after scaling a text box from a corner; otherwise the
  // size comes from fontSize.
  fontPx?: number;
  // A pen stroke: x,y pairs relative to the element's corner. An arrow:
  // its start and end, the same way.
  points?: number[];
  // An arrow's ends can be fastened to other elements, by id.
  from?: string;
  to?: string;
}

export interface CanvasElement {
  id: string;
  type: ElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  z: number;
  data: ElementData;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export type Handle = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';

export const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
export const SHAPES: ElementType[] = ['rectangle', 'ellipse', 'diamond'];
export const COLORS: ColorName[] = ['ink', 'brown', 'red', 'blue', 'green', 'gold'];
export const FILLS: FillName[] = ['none', ...COLORS];

export const COLOR_LABEL: Record<ColorName, string> = {
  ink: 'Ink',
  brown: 'Brown',
  red: 'Red',
  blue: 'Blue',
  green: 'Green',
  gold: 'Gold',
};

// Font sizes in canvas units.
export const FONT_PX: Record<FontSize, number> = { sm: 14, md: 18, lg: 26, xl: 38 };
export const MIN_FONT_PX = 6;
export const MAX_FONT_PX = 400;
export const LINE_HEIGHT = 1.4;

// The pen remembers its own colour and thickness, apart from shapes.
export const DEFAULT_PEN: Pick<ElementStyle, 'stroke' | 'strokeWidth'> = {
  stroke: 'ink',
  strokeWidth: 4,
};

export function textAlignOf(el: Pick<CanvasElement, 'type' | 'data'>): TextAlign {
  return el.data.textAlign ?? (el.type === 'text' ? 'left' : 'center');
}

export function fontPxOf(data: Pick<ElementData, 'fontSize' | 'fontPx'>): number {
  return data.fontPx ?? FONT_PX[data.fontSize];
}

// Dragging a text box's corner scales the text with it.
export function scaleText(
  start: CanvasElement,
  rect: Rect,
): Pick<CanvasElement, 'x' | 'y' | 'width' | 'height' | 'data'> {
  const scale = rect.width / start.width;
  const fontPx = Math.min(MAX_FONT_PX, Math.max(MIN_FONT_PX, fontPxOf(start.data) * scale));
  return {
    ...rect,
    height: Math.round(start.height * scale * 10) / 10,
    data: { ...start.data, fontPx: Math.round(fontPx * 10) / 10 },
  };
}

export const DEFAULT_STYLE: ElementStyle = {
  stroke: 'ink',
  fill: 'none',
  strokeWidth: 2,
  strokeStyle: 'solid',
  fontSize: 'md',
};

export const MIN_SIZE = 8;
export const DEFAULT_SHAPE_SIZE = { width: 160, height: 100 };
export const DEFAULT_TEXT_WIDTH = 240;

export function strokeVar(color: ColorName): string {
  return `var(--canvas-${color})`;
}

export function fillVar(fill: FillName): string {
  return fill === 'none' ? 'transparent' : `var(--canvas-${fill}-fill)`;
}

export function dashArray(style: StrokeStyle, width: number): string | null {
  if (style === 'dashed') return `${width * 4} ${width * 3}`;
  if (style === 'dotted') return `0 ${width * 2.5}`;
  return null;
}

export function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? fallbackUuid();
}

function fallbackUuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function createElement(
  type: ElementType,
  rect: Rect,
  style: ElementStyle,
  z: number,
  text = '',
): CanvasElement {
  return {
    id: newId(),
    type,
    ...roundRect(rect),
    z,
    data: { ...style, text },
  };
}

// The rectangle spanned by two corners, in either direction.
export function rectFromPoints(a: Point, b: Point): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(b.x - a.x),
    height: Math.abs(b.y - a.y),
  };
}

// Dragging a shape tool with Shift held draws a square or circle.
export function squareFromPoints(a: Point, b: Point): Rect {
  const side = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  return rectFromPoints(a, {
    x: a.x + Math.sign(b.x - a.x || 1) * side,
    y: a.y + Math.sign(b.y - a.y || 1) * side,
  });
}

export function roundRect(rect: Rect): Rect {
  const r = (n: number) => Math.round(n * 10) / 10;
  return { x: r(rect.x), y: r(rect.y), width: r(rect.width), height: r(rect.height) };
}

// New bounds when `handle` is dragged by (dx, dy). Keeps the opposite edge
// in place and never goes below MIN_SIZE (it stops instead of flipping).
export function resizeRect(
  start: Rect,
  handle: Handle,
  dx: number,
  dy: number,
  keepRatio = false,
): Rect {
  let { x, y, width, height } = start;
  const right = x + width;
  const bottom = y + height;

  if (handle.includes('e')) width = Math.max(MIN_SIZE, start.width + dx);
  if (handle.includes('s')) height = Math.max(MIN_SIZE, start.height + dy);
  if (handle.includes('w')) {
    width = Math.max(MIN_SIZE, start.width - dx);
    x = right - width;
  }
  if (handle.includes('n')) {
    height = Math.max(MIN_SIZE, start.height - dy);
    y = bottom - height;
  }

  if (keepRatio && handle.length === 2 && start.width > 0 && start.height > 0) {
    const ratio = start.width / start.height;
    if (width / height > ratio) height = width / ratio;
    else width = height * ratio;
    if (handle.includes('w')) x = right - width;
    if (handle.includes('n')) y = bottom - height;
  }

  return roundRect({ x, y, width, height });
}

export function intersects(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function boundsOf(rects: Rect[]): Rect | null {
  if (rects.length === 0) return null;
  const minX = Math.min(...rects.map((r) => r.x));
  const minY = Math.min(...rects.map((r) => r.y));
  const maxX = Math.max(...rects.map((r) => r.x + r.width));
  const maxY = Math.max(...rects.map((r) => r.y + r.height));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function topZ(elements: Iterable<CanvasElement>): number {
  let z = 0;
  for (const el of elements) z = Math.max(z, el.z);
  return z;
}

export function bottomZ(elements: Iterable<CanvasElement>): number {
  let z = 0;
  for (const el of elements) z = Math.min(z, el.z);
  return z;
}

// Copies with new ids, moved by `offset`, stacked above everything else.
// A copied arrow stays fastened to copies made with it, and lets go of the rest.
export function cloneElements(
  source: CanvasElement[],
  offset: Point,
  startZ: number,
): CanvasElement[] {
  const ids = new Map(source.map((el) => [el.id, newId()]));
  return [...source]
    .sort((a, b) => a.z - b.z)
    .map((el, i) => {
      const data = { ...el.data };
      if (el.type === 'arrow') {
        data.from = data.from && ids.get(data.from);
        data.to = data.to && ids.get(data.to);
      }
      return {
        ...el,
        id: ids.get(el.id)!,
        x: el.x + offset.x,
        y: el.y + offset.y,
        z: startZ + i + 1,
        data,
      };
    });
}

// What to send to the server so it matches `current`, given what it last
// accepted (`saved`). Unchanged elements keep the same object, so a
// reference check is enough.
export function diffElements(
  saved: ReadonlyMap<string, CanvasElement>,
  current: ReadonlyMap<string, CanvasElement>,
): { upserts: CanvasElement[]; deletes: string[] } {
  const upserts = [...current.values()].filter((el) => saved.get(el.id) !== el);
  const deletes = [...saved.keys()].filter((id) => !current.has(id));
  return { upserts, deletes };
}

// Fills in anything missing from data saved by an older version.
export function withDefaults(el: CanvasElement): CanvasElement {
  const data: Partial<ElementData> = el.data ?? {};
  return { ...el, data: { ...DEFAULT_STYLE, text: '', ...data } };
}

// ---- Hit testing by the real outline ----

// Whether the point is on the element's outline (within `tolerance`) or,
// for text, a filled shape or a shape with text, anywhere inside it. An
// empty, unfilled shape lets clicks through to whatever is underneath.
export function hitElement(el: CanvasElement, p: Point, tolerance: number): boolean {
  if (el.type === 'draw' || el.type === 'arrow') return onStroke(el, p, tolerance);
  if (el.type === 'text') return insideRect(el, p, tolerance);
  const solid = el.data.fill !== 'none' || el.data.text.trim() !== '';
  return edgeDistance(el, p) <= tolerance || (solid && isInside(el, p));
}

// Whether the point is inside the element's shape (or on its outline).
export function containsPoint(el: CanvasElement, p: Point, tolerance = 0): boolean {
  if (el.type === 'draw' || el.type === 'arrow') return onStroke(el, p, tolerance);
  if (el.type === 'text' || el.type === 'rectangle') return insideRect(el, p, tolerance);
  return isInside(el, p) || edgeDistance(el, p) <= tolerance;
}

function insideRect(r: Rect, p: Point, pad: number): boolean {
  return (
    p.x >= r.x - pad &&
    p.x <= r.x + r.width + pad &&
    p.y >= r.y - pad &&
    p.y <= r.y + r.height + pad
  );
}

function isInside(el: CanvasElement, p: Point): boolean {
  const hw = el.width / 2;
  const hh = el.height / 2;
  const dx = p.x - (el.x + hw);
  const dy = p.y - (el.y + hh);
  switch (el.type) {
    case 'ellipse':
      return (dx * dx) / (hw * hw) + (dy * dy) / (hh * hh) <= 1;
    case 'diamond':
      return Math.abs(dx) / hw + Math.abs(dy) / hh <= 1;
    default:
      return insideRect(el, p, 0);
  }
}

// Approximate distance from the point to the element's outline.
function edgeDistance(el: CanvasElement, p: Point): number {
  const hw = Math.max(el.width / 2, 0.5);
  const hh = Math.max(el.height / 2, 0.5);
  const dx = p.x - (el.x + hw);
  const dy = p.y - (el.y + hh);
  switch (el.type) {
    case 'ellipse': {
      const t = Math.sqrt((dx * dx) / (hw * hw) + (dy * dy) / (hh * hh));
      return Math.abs(t - 1) * Math.min(hw, hh);
    }
    case 'diamond': {
      const t = Math.abs(dx) / hw + Math.abs(dy) / hh;
      return (Math.abs(t - 1) * hw * hh) / Math.hypot(hw, hh);
    }
    default: {
      // Rectangle: distance to the nearest side, inside or out.
      const ox = Math.abs(dx) - hw;
      const oy = Math.abs(dy) - hh;
      if (ox <= 0 && oy <= 0) return Math.min(-ox, -oy);
      return Math.hypot(Math.max(ox, 0), Math.max(oy, 0));
    }
  }
}

// ---- Pen strokes ----

// Whether the point is on the stroke, allowing for its thickness.
function onStroke(el: CanvasElement, p: Point, tolerance: number): boolean {
  const pts = el.data.points ?? [];
  const reach = tolerance + el.data.strokeWidth / 2;
  const x = p.x - el.x;
  const y = p.y - el.y;
  if (pts.length === 2) return Math.hypot(x - pts[0], y - pts[1]) <= reach;
  for (let i = 2; i < pts.length; i += 2) {
    const d = segmentDistance(x, y, pts[i - 2], pts[i - 1], pts[i], pts[i + 1]);
    if (d <= reach) return true;
  }
  return false;
}

function segmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// Room for the points in the element's data; the server allows 20,000
// characters for all of it.
const MAX_POINTS_CHARS = 16_000;

// A pen stroke through world points: the element frames the points, which
// are stored relative to its corner, thinned out so long strokes still fit.
export function strokeElement(
  id: string,
  world: Point[],
  style: ElementStyle,
  z: number,
): CanvasElement {
  let kept = world;
  for (let tolerance = 0.4; ; tolerance *= 2) {
    kept = simplify(world, tolerance);
    if (kept.length * 14 <= MAX_POINTS_CHARS || tolerance > 64) break;
  }
  const minX = Math.min(...kept.map((p) => p.x));
  const minY = Math.min(...kept.map((p) => p.y));
  const maxX = Math.max(...kept.map((p) => p.x));
  const maxY = Math.max(...kept.map((p) => p.y));
  const x = round1(minX);
  const y = round1(minY);
  return {
    id,
    type: 'draw',
    x,
    y,
    width: Math.max(1, round1(maxX - minX)),
    height: Math.max(1, round1(maxY - minY)),
    z,
    data: { ...style, text: '', points: kept.flatMap((p) => [round1(p.x - x), round1(p.y - y)]) },
  };
}

// The stroke stretched to a new frame (when its frame is resized).
export function scaleStroke(start: CanvasElement, rect: Rect): Partial<CanvasElement> {
  const sx = rect.width / start.width;
  const sy = rect.height / start.height;
  const points = (start.data.points ?? []).map((n, i) => round1(n * (i % 2 === 0 ? sx : sy)));
  return { ...rect, data: { ...start.data, points } };
}

// A smooth SVG path through the points: curves via the midpoints.
export function strokePath(points: number[] | undefined): string {
  const pts = points ?? [];
  if (pts.length < 2) return '';
  const [x0, y0] = pts;
  if (pts.length === 2) return `M${x0} ${y0}l0.01 0`;
  if (pts.length === 4) return `M${x0} ${y0}L${pts[2]} ${pts[3]}`;
  let d = `M${x0} ${y0}`;
  for (let i = 2; i < pts.length - 2; i += 2) {
    const mx = round1((pts[i] + pts[i + 2]) / 2);
    const my = round1((pts[i + 1] + pts[i + 3]) / 2);
    d += `Q${pts[i]} ${pts[i + 1]} ${mx} ${my}`;
  }
  return d + `L${pts[pts.length - 2]} ${pts[pts.length - 1]}`;
}

// Ramer-Douglas-Peucker: drops points that lie within `tolerance` of the
// line between their neighbours.
export function simplify(points: Point[], tolerance: number): Point[] {
  if (points.length <= 2) return points;
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = keep[points.length - 1] = true;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop()!;
    let worst = 0;
    let index = -1;
    const a = points[first];
    const b = points[last];
    for (let i = first + 1; i < last; i++) {
      const d = segmentDistance(points[i].x, points[i].y, a.x, a.y, b.x, b.y);
      if (d > worst) {
        worst = d;
        index = i;
      }
    }
    if (index !== -1 && worst > tolerance) {
      keep[index] = true;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

// ---- Arrows ----

// Space left between an arrow's end and the element it is fastened to.
const ARROW_GAP = 6;

// An arrow from `a` to `b` (world points), framed by its two ends.
export function arrowElement(
  id: string,
  a: Point,
  b: Point,
  data: ElementData,
  z: number,
): CanvasElement {
  const x = round1(Math.min(a.x, b.x));
  const y = round1(Math.min(a.y, b.y));
  return {
    id,
    type: 'arrow',
    x,
    y,
    width: Math.max(1, round1(Math.abs(b.x - a.x))),
    height: Math.max(1, round1(Math.abs(b.y - a.y))),
    z,
    data: { ...data, points: [round1(a.x - x), round1(a.y - y), round1(b.x - x), round1(b.y - y)] },
  };
}

// The arrow's start and end in world coordinates.
export function arrowEnds(el: CanvasElement): [Point, Point] {
  const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = el.data.points ?? [];
  return [
    { x: el.x + x0, y: el.y + y0 },
    { x: el.x + x1, y: el.y + y1 },
  ];
}

// Arrows fastened to elements follow them. Only arrows whose ends moved
// are replaced; with none, the same map comes back.
export function routeArrows(
  elements: ReadonlyMap<string, CanvasElement>,
): ReadonlyMap<string, CanvasElement> {
  let next: Map<string, CanvasElement> | null = null;
  for (const el of elements.values()) {
    if (el.type !== 'arrow') continue;
    const routed = routeArrow(el, elements);
    if (routed !== el) (next ??= new Map(elements)).set(el.id, routed);
  }
  return next ?? elements;
}

function routeArrow(
  el: CanvasElement,
  elements: ReadonlyMap<string, CanvasElement>,
): CanvasElement {
  const target = (id?: string) => {
    const t = id ? elements.get(id) : undefined;
    return t && t.type !== 'arrow' ? t : undefined;
  };
  const from = target(el.data.from);
  const to = target(el.data.to);
  if (!from && !to) return el;
  const [a, b] = arrowEnds(el);
  const start = from ? edgePoint(from, to ? centerOf(to) : b) : a;
  const end = to ? edgePoint(to, from ? centerOf(from) : a) : b;
  const next = arrowElement(el.id, start, end, el.data, el.z);
  const same =
    next.x === el.x &&
    next.y === el.y &&
    next.width === el.width &&
    next.height === el.height &&
    next.data.points!.every((n, i) => n === el.data.points?.[i]);
  return same ? el : next;
}

function centerOf(r: Rect): Point {
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}

// Where a line from the element's centre toward `toward` leaves its
// outline, plus a small gap.
function edgePoint(el: CanvasElement, toward: Point): Point {
  const c = centerOf(el);
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  const length = Math.hypot(dx, dy);
  if (length < 1e-6) return c;
  const hw = Math.max(el.width / 2, 0.5);
  const hh = Math.max(el.height / 2, 0.5);
  const t =
    el.type === 'ellipse'
      ? 1 / Math.sqrt((dx * dx) / (hw * hw) + (dy * dy) / (hh * hh))
      : el.type === 'diamond'
        ? 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh)
        : Math.min(hw / Math.abs(dx || 1e-9), hh / Math.abs(dy || 1e-9));
  const gap = ARROW_GAP / length;
  return { x: c.x + dx * (t + gap), y: c.y + dy * (t + gap) };
}

// The line and the head of an arrow, in its own coordinates. The head is
// apart so it stays solid on a dashed line.
export function arrowPaths(el: CanvasElement): { line: string; head: string } {
  const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = el.data.points ?? [];
  const angle = Math.atan2(y1 - y0, x1 - x0);
  const size = Math.min(8 + el.data.strokeWidth * 3, Math.hypot(x1 - x0, y1 - y0) / 2 + 4);
  const wing = (turn: number) =>
    `${round1(x1 - size * Math.cos(angle + turn))} ${round1(y1 - size * Math.sin(angle + turn))}`;
  return {
    line: `M${x0} ${y0}L${x1} ${y1}`,
    head: `M${wing(0.45)}L${x1} ${y1}L${wing(-0.45)}`,
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
