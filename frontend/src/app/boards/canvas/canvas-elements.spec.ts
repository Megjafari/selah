import {
  CanvasElement,
  DEFAULT_STYLE,
  arrowElement,
  arrowEnds,
  routeArrows,
  cloneElements,
  createElement,
  diffElements,
  rectFromPoints,
  resizeRect,
  containsPoint,
  hitElement,
  scaleText,
  scaleStroke,
  simplify,
  strokeElement,
  strokePath,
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

describe('pen strokes', () => {
  const pen = { ...DEFAULT_STYLE, stroke: 'red' as const, strokeWidth: 8 as const };

  it('frames the points and stores them relative to the corner', () => {
    const s = strokeElement(
      's',
      [
        { x: 10, y: 20 },
        { x: 60, y: 30 },
        { x: 40, y: 80 },
      ],
      pen,
      3,
    );

    expect(s).toMatchObject({ type: 'draw', x: 10, y: 20, width: 50, height: 60, z: 3 });
    expect(s.data.points).toEqual([0, 0, 50, 10, 30, 60]);
    expect(s.data).toMatchObject({ stroke: 'red', strokeWidth: 8 });
  });

  it('gives a single dot a frame of at least 1', () => {
    const s = strokeElement('s', [{ x: 5, y: 5 }], pen, 1);

    expect(s).toMatchObject({ width: 1, height: 1 });
    expect(strokePath(s.data.points)).toMatch(/^M0 0l/);
  });

  it('drops points that lie on a straight line', () => {
    const line = Array.from({ length: 50 }, (_, i) => ({ x: i, y: i * 2 }));
    expect(simplify(line, 0.5)).toEqual([line[0], line[49]]);
  });

  it('thins out a very long stroke so it fits what the server keeps', () => {
    const wiggle = Array.from({ length: 6000 }, (_, i) => ({
      x: i * 0.7,
      y: Math.sin(i / 3) * 40,
    }));
    const s = strokeElement('s', wiggle, pen, 1);

    expect(JSON.stringify(s.data).length).toBeLessThan(20_000);
  });

  it('stretches the points with its frame', () => {
    const s = strokeElement(
      's',
      [
        { x: 0, y: 0 },
        { x: 100, y: 50 },
      ],
      pen,
      1,
    );
    const scaled = scaleStroke(s, { x: 0, y: 0, width: 200, height: 25 });

    expect(scaled.data!.points).toEqual([0, 0, 200, 25]);
  });

  it('is hit near the line, allowing for its thickness, but not inside its frame', () => {
    const s = strokeElement(
      's',
      [
        { x: 0, y: 0 },
        { x: 100, y: 100 },
      ],
      pen,
      1,
    );

    expect(hitElement(s, { x: 50, y: 56 }, 2)).toBe(true);
    expect(hitElement(s, { x: 90, y: 10 }, 2)).toBe(false);
    expect(containsPoint(s, { x: 90, y: 10 }, 2)).toBe(false);
  });

  it('draws a smooth path through the points', () => {
    expect(strokePath([0, 0, 10, 0, 20, 10, 30, 10])).toBe('M0 0Q10 0 15 5Q20 10 25 10L30 10');
    expect(strokePath([])).toBe('');
  });

  describe('arrows', () => {
    const data = { ...DEFAULT_STYLE, text: '' };
    const box = (id: string, x: number): CanvasElement => ({ ...el(id, x), y: 0 });

    it('runs from edge to edge of the elements it is fastened to, and follows them', () => {
      const a = box('a', 0); // 0..100 x 0..50
      const b = box('b', 300); // 300..400 x 0..50
      const arrow = arrowElement(
        'x',
        { x: 0, y: 0 },
        { x: 1, y: 1 },
        { ...data, from: 'a', to: 'b' },
        2,
      );
      const routed = routeArrows(
        new Map([
          ['a', a],
          ['b', b],
          ['x', arrow],
        ]),
      );
      expect(arrowEnds(routed.get('x')!)).toEqual([
        { x: 106, y: 25 },
        { x: 294, y: 25 },
      ]);

      const moved = routeArrows(new Map(routed).set('b', { ...b, y: 200 }));
      const [start, end] = arrowEnds(moved.get('x')!);
      expect(end.y).toBeLessThan(200);
      expect(start.y).toBeGreaterThan(25);
    });

    it('leaves the map alone when no arrow has to move', () => {
      const arrow = arrowElement('x', { x: 0, y: 0 }, { x: 50, y: 50 }, data, 1);
      const map = new Map([['x', arrow]]);
      expect(routeArrows(map)).toBe(map);
    });

    it('keeps its last place when what it was fastened to is gone', () => {
      const arrow = arrowElement('x', { x: 0, y: 0 }, { x: 50, y: 50 }, { ...data, to: 'gone' }, 1);
      expect(routeArrows(new Map([['x', arrow]])).get('x')).toBe(arrow);
    });

    it('stays fastened to copies made with it, and lets go of the rest', () => {
      const a = box('a', 0);
      const arrow = arrowElement(
        'x',
        { x: 0, y: 0 },
        { x: 50, y: 50 },
        { ...data, from: 'a', to: 'b' },
        2,
      );
      const [copyA, copyArrow] = cloneElements([a, arrow], { x: 10, y: 10 }, 5);
      expect(copyArrow.data.from).toBe(copyA.id);
      expect(copyArrow.data.to).toBeUndefined();
    });
  });
});
