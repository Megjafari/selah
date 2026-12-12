// A board's canvas as an AI reads and edits it. Elements are kept by
// Selah as { id, type, x, y, width, height, z, data }; data holds the text
// and style. Arrows are fastened to shapes by id (data.from, data.to); the
// canvas routes them to the shapes' edges when it draws them.

import { randomUUID } from 'node:crypto';

export interface CanvasElement {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  z: number;
  data: Record<string, unknown> & { text?: string; from?: string; to?: string };
}

export const SHAPES = ['text', 'rectangle', 'ellipse', 'diamond'] as const;
export const COLORS = ['ink', 'brown', 'red', 'blue', 'green', 'gold'] as const;
export const FILLS = ['none', ...COLORS] as const;
export const LINE_STYLES = ['solid', 'dashed', 'dotted'] as const;
export const FONT_SIZES = ['sm', 'md', 'lg', 'xl'] as const;
const FONT_PX = { sm: 14, md: 18, lg: 26, xl: 38 };

export interface Style {
  text?: string;
  color?: (typeof COLORS)[number];
  fill?: (typeof FILLS)[number];
  lineStyle?: (typeof LINE_STYLES)[number];
  fontSize?: (typeof FONT_SIZES)[number];
}

export interface NewElement extends Style {
  ref?: string;
  type: (typeof SHAPES)[number] | 'arrow';
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  from?: string;
  to?: string;
}

export interface ElementChange extends Style {
  id: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

const round = (n: number) => Math.round(n * 10) / 10;

// The canvas in a form an AI can read and point at: every shape with its id,
// place, size, text and colours, the arrows by the shapes they join, and the
// area in use, so new things can go beside it.
export function describeCanvas(elements: CanvasElement[]) {
  const byId = new Map(elements.map((e) => [e.id, e]));
  const textOf = (id?: string) => (id ? (byId.get(id)?.data.text?.trim() ?? null) : null);
  const shapes = elements
    .filter((e) => e.type !== 'arrow' && e.type !== 'draw')
    .map((e) => ({
      id: e.id,
      type: e.type,
      text: e.data.text?.trim() ?? '',
      x: e.x,
      y: e.y,
      width: e.width,
      height: e.height,
      color: e.data.stroke,
      fill: e.data.fill,
    }));
  const arrows = elements
    .filter((e) => e.type === 'arrow')
    .map((e) => ({
      id: e.id,
      from: e.data.from ?? null,
      to: e.data.to ?? null,
      fromText: textOf(e.data.from),
      toText: textOf(e.data.to),
      label: e.data.text?.trim() ?? '',
      lineStyle: e.data.strokeStyle,
    }));
  const drawn = elements.filter((e) => e.type !== 'arrow');
  const area = drawn.length
    ? {
        left: Math.min(...drawn.map((e) => e.x)),
        top: Math.min(...drawn.map((e) => e.y)),
        right: Math.max(...drawn.map((e) => e.x + e.width)),
        bottom: Math.max(...drawn.map((e) => e.y + e.height)),
      }
    : null;
  return { shapes, arrows, penStrokes: elements.filter((e) => e.type === 'draw').length, area };
}

function styleData(s: Style): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  if (s.text !== undefined) data.text = s.text;
  if (s.color) data.stroke = s.color;
  if (s.fill) data.fill = s.fill;
  if (s.lineStyle) data.strokeStyle = s.lineStyle;
  if (s.fontSize) {
    data.fontSize = s.fontSize;
    data.fontPx = undefined;
  }
  return data;
}

// Rough place for a fastened arrow, from centre to centre; the canvas routes
// it to the shapes' edges when drawn.
function arrowBetween(from: CanvasElement, to: CanvasElement) {
  const a = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  const b = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x: round(x),
    y: round(y),
    width: Math.max(1, round(Math.abs(b.x - a.x))),
    height: Math.max(1, round(Math.abs(b.y - a.y))),
    points: [a.x - x, a.y - y, b.x - x, b.y - y].map(round),
  };
}

// Turns an AI's additions, changes and deletions into one save for Selah.
// New elements can point at each other by `ref`; deleting a shape also
// deletes the arrows fastened to it, and moving one moves its arrows.
export function planCanvasEdit(
  current: CanvasElement[],
  edit: { add?: NewElement[]; update?: ElementChange[]; remove?: string[] },
  newId: () => string = randomUUID,
) {
  const all = new Map(current.map((e) => [e.id, e]));
  const refs = new Map<string, string>();
  const changed = new Map<string, CanvasElement>();
  let z = Math.max(0, ...current.map((e) => e.z));

  for (const change of edit.update ?? []) {
    const el = all.get(change.id);
    if (!el) throw new Error(`No element with id ${change.id} on this board; read_canvas lists them.`);
    const { id: _, text: __, color: ___, fill: ____, lineStyle: _____, fontSize: ______, ...box } = change;
    const next = { ...el, ...box, data: { ...el.data, ...styleData(change) } };
    all.set(el.id, next);
    changed.set(el.id, next);
  }

  for (const add of edit.add ?? []) {
    if (add.type === 'arrow') continue;
    if (add.x === undefined || add.y === undefined) throw new Error(`A new ${add.type} needs x and y.`);
    const fontPx = FONT_PX[add.fontSize ?? 'md'];
    const lines = (add.text ?? '').split('\n').length;
    const el: CanvasElement = {
      id: newId(),
      type: add.type,
      x: add.x,
      y: add.y,
      width: add.width ?? (add.type === 'text' ? 240 : 160),
      height: add.height ?? (add.type === 'text' ? Math.ceil(fontPx * 1.4 * lines) : 100),
      z: ++z,
      data: { text: '', ...styleData(add) },
    };
    if (add.ref) refs.set(add.ref, el.id);
    all.set(el.id, el);
    changed.set(el.id, el);
  }

  const resolve = (ref?: string) => (ref ? (refs.get(ref) ?? ref) : undefined);
  for (const add of edit.add ?? []) {
    if (add.type !== 'arrow') continue;
    const from = all.get(resolve(add.from) ?? '');
    const to = all.get(resolve(add.to) ?? '');
    if (!from || !to || from.type === 'arrow' || to.type === 'arrow')
      throw new Error('An arrow needs `from` and `to`: ids of shapes on the board, or refs of shapes added in this call.');
    const { points, ...box } = arrowBetween(from, to);
    const el: CanvasElement = {
      id: newId(),
      type: 'arrow',
      ...box,
      z: ++z,
      data: { text: '', ...styleData(add), from: from.id, to: to.id, points },
    };
    all.set(el.id, el);
    changed.set(el.id, el);
  }

  // Arrows follow moved or resized shapes.
  for (const el of all.values()) {
    if (el.type !== 'arrow') continue;
    const from = all.get(el.data.from ?? '');
    const to = all.get(el.data.to ?? '');
    if (from && to && (changed.has(from.id) || changed.has(to.id)) && !changed.has(el.id)) {
      const { points, ...box } = arrowBetween(from, to);
      changed.set(el.id, { ...el, ...box, data: { ...el.data, points } });
    }
  }

  const removed = new Set(edit.remove ?? []);
  for (const id of removed) if (!all.has(id)) throw new Error(`No element with id ${id} on this board.`);
  for (const el of all.values())
    if (el.type === 'arrow' && (removed.has(el.data.from ?? '') || removed.has(el.data.to ?? ''))) removed.add(el.id);
  for (const id of removed) changed.delete(id);

  return { upserts: [...changed.values()], deletes: [...removed], refs: Object.fromEntries(refs) };
}
