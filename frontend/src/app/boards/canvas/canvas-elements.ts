// Free-form elements drawn on a board's canvas (shapes and text), next to
// the note cards. Elements are immutable: every change makes a new object,
// so undo, redo and "what changed since the last save" are cheap to work out.

export type ElementType = 'text' | 'rectangle' | 'ellipse' | 'diamond';
export type StrokeStyle = 'solid' | 'dashed' | 'dotted';
export type FontSize = 'sm' | 'md' | 'lg' | 'xl';
export type TextAlign = 'left' | 'center' | 'right';

// Colours are stored by name so they follow the light or dark theme.
export type ColorName = 'ink' | 'brown' | 'red' | 'blue' | 'green' | 'gold';
export type FillName = 'none' | ColorName;

export interface ElementStyle {
  stroke: ColorName;
  fill: FillName;
  strokeWidth: 1 | 2 | 4;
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
export function cloneElements(
  source: CanvasElement[],
  offset: Point,
  startZ: number,
): CanvasElement[] {
  return [...source]
    .sort((a, b) => a.z - b.z)
    .map((el, i) => ({
      ...el,
      id: newId(),
      x: el.x + offset.x,
      y: el.y + offset.y,
      z: startZ + i + 1,
      data: { ...el.data },
    }));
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
  if (el.type === 'text') return insideRect(el, p, tolerance);
  const solid = el.data.fill !== 'none' || el.data.text.trim() !== '';
  return edgeDistance(el, p) <= tolerance || (solid && isInside(el, p));
}

// Whether the point is inside the element's shape (or on its outline).
export function containsPoint(el: CanvasElement, p: Point, tolerance = 0): boolean {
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
