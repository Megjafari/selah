import {
  CanvasElement,
  DEFAULT_STYLE,
  cloneElements,
  createElement,
  diffElements,
  rectFromPoints,
  resizeRect,
  containsPoint,
  hitElement,
  scaleText,
  squareFromPoints,
  withDefaults,
} from './canvas-elements';
import { CanvasHistory } from './canvas-history';

const el = (id: string, x = 0): CanvasElement => ({
  id,
  type: 'rectangle',
  x,
  y: 0,
  width: 100,
  height: 50,
  z: 1,
  data: { ...DEFAULT_STYLE, text: '' },
});

describe('canvas elements', () => {
  it('spans a rectangle between two corners in any direction', () => {
    expect(rectFromPoints({ x: 50, y: 40 }, { x: 10, y: 0 })).toEqual({
      x: 10,
      y: 0,
      width: 40,
      height: 40,
    });
    expect(squareFromPoints({ x: 0, y: 0 }, { x: 30, y: 10 })).toEqual({
      x: 0,
      y: 0,
      width: 30,
      height: 30,
    });
  });

  it('resizes from any handle, keeping the opposite edge and a minimum size', () => {
    const start = { x: 10, y: 10, width: 100, height: 50 };
    expect(resizeRect(start, 'se', 20, 10)).toEqual({ x: 10, y: 10, width: 120, height: 60 });
    expect(resizeRect(start, 'nw', 20, 10)).toEqual({ x: 30, y: 20, width: 80, height: 40 });
    expect(resizeRect(start, 'w', 500, 0)).toEqual({ x: 102, y: 10, width: 8, height: 50 });
    const square = resizeRect(start, 'se', 100, 0, true);
    expect(square.width / square.height).toBeCloseTo(2);
  });

  it('creates elements with a fresh id and the given style', () => {
    const a = createElement('ellipse', { x: 1, y: 2, width: 3, height: 4 }, DEFAULT_STYLE, 5);
    const b = createElement('ellipse', { x: 1, y: 2, width: 3, height: 4 }, DEFAULT_STYLE, 5);
    expect(a.id).not.toBe(b.id);
    expect(a).toMatchObject({ type: 'ellipse', z: 5, data: { stroke: 'ink', text: '' } });
  });

  it('copies elements with new ids, moved and stacked on top', () => {
    const copies = cloneElements([el('a', 10)], { x: 24, y: 24 }, 7);
    expect(copies[0]).toMatchObject({ x: 34, y: 24, z: 8 });
    expect(copies[0].id).not.toBe('a');
  });

  it('finds what changed since the last save by reference', () => {
    const a = el('a');
    const b = el('b');
    const saved = new Map([
      ['a', a],
      ['b', b],
    ]);
    const moved = { ...b, x: 5 };
    const added = el('c');
    const current = new Map([
      ['b', moved],
      ['c', added],
    ]);

    expect(diffElements(saved, current)).toEqual({ upserts: [moved, added], deletes: ['a'] });
    expect(diffElements(current, current)).toEqual({ upserts: [], deletes: [] });
  });

  it('scales text size with the box, within limits', () => {
    const text = { ...el('t'), type: 'text' as const, width: 100, height: 25 };
    const bigger = scaleText(text, { x: 0, y: 0, width: 300, height: 75 });
    expect(bigger).toMatchObject({ width: 300, height: 75, data: { fontPx: 54 } });
    expect(scaleText(text, { x: 0, y: 0, width: 1, height: 1 }).data.fontPx).toBe(6);
  });

  it('hits shapes by their outline, and inside only when filled or labelled', () => {
    const box = { ...el('b'), width: 100, height: 100 };
    expect(hitElement(box, { x: 2, y: 50 }, 4)).toBe(true);
    expect(hitElement(box, { x: 50, y: 50 }, 4)).toBe(false);
    expect(hitElement({ ...box, data: { ...box.data, fill: 'red' } }, { x: 50, y: 50 }, 4)).toBe(
      true,
    );
    expect(hitElement({ ...box, data: { ...box.data, text: 'Hi' } }, { x: 50, y: 50 }, 4)).toBe(
      true,
    );

    const ring = { ...box, type: 'ellipse' as const };
    expect(hitElement(ring, { x: 50, y: 1 }, 4)).toBe(true);
    expect(hitElement(ring, { x: 3, y: 3 }, 4)).toBe(false);
    expect(containsPoint(ring, { x: 50, y: 50 })).toBe(true);
    expect(containsPoint(ring, { x: 3, y: 3 })).toBe(false);

    const diamond = { ...box, type: 'diamond' as const };
    expect(hitElement(diamond, { x: 75, y: 25 }, 4)).toBe(true);
    expect(containsPoint(diamond, { x: 5, y: 5 })).toBe(false);
  });

  it('fills in style missing from older data', () => {
    const old = { ...el('a'), data: { text: 'hi' } } as unknown as CanvasElement;
    expect(withDefaults(old).data).toEqual({ ...DEFAULT_STYLE, text: 'hi' });
  });
});

describe('CanvasHistory', () => {
  it('undoes and redoes snapshots, and a new change clears redo', () => {
    const history = new CanvasHistory();
    const s0 = new Map();
    const s1 = new Map([['a', el('a')]]);
    const s2 = new Map([['a', el('a', 9)]]);

    history.record(s0);
    history.record(s1);
    expect(history.undo(s2)).toBe(s1);
    expect(history.undo(s1)).toBe(s0);
    expect(history.canUndo).toBe(false);
    expect(history.redo(s0)).toBe(s1);

    history.record(s1);
    expect(history.canRedo).toBe(false);
  });
});
