import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CanvasElement, describeCanvas, planCanvasEdit } from './canvas.js';

const el = (id: string, type: string, x: number, data: CanvasElement['data'] = {}, z = 1): CanvasElement => ({
  id, type, x, y: 0, width: 100, height: 50, z, data,
});

const board = [
  el('a', 'rectangle', 0, { text: 'Jakob', stroke: 'blue' }),
  el('b', 'ellipse', 300, { text: 'Josef ' }, 2),
  el('c', 'arrow', 50, { from: 'a', to: 'b', text: 'far till' }, 3),
  el('e', 'draw', 0, {}, 4),
];

test('describes the canvas with ids, places, arrows and the area in use', () => {
  const d = describeCanvas(board);
  assert.deepEqual(d.shapes.map((s) => [s.id, s.text, s.x, s.color]), [
    ['a', 'Jakob', 0, 'blue'],
    ['b', 'Josef', 300, undefined],
  ]);
  assert.deepEqual(d.arrows[0], {
    id: 'c', from: 'a', to: 'b', fromText: 'Jakob', toText: 'Josef', label: 'far till', lineStyle: undefined,
  });
  assert.equal(d.penStrokes, 1);
  assert.deepEqual(d.area, { left: 0, top: 0, right: 400, bottom: 50 });
});

test('adds shapes and arrows between them by ref, on top', () => {
  let n = 0;
  const plan = planCanvasEdit(
    board,
    {
      add: [
        { type: 'arrow', from: 'a', to: 'ruben', text: 'far till' },
        { type: 'rectangle', ref: 'ruben', x: 0, y: 200, text: 'Ruben', color: 'green', fill: 'green' },
        { type: 'text', x: 0, y: -80, text: 'Jakobs söner', fontSize: 'xl' },
      ],
    },
    () => `new${++n}`,
  );
  const [ruben, title, arrow] = plan.upserts;
  assert.deepEqual(ruben.data, { text: 'Ruben', stroke: 'green', fill: 'green' });
  assert.equal(title.height, 54);
  assert.deepEqual([arrow.type, arrow.data.from, arrow.data.to], ['arrow', 'a', 'new1']);
  assert.deepEqual(plan.upserts.map((e) => e.z), [5, 6, 7]);
  assert.deepEqual(plan.refs, { ruben: 'new1' });
});

test('moving a shape moves its arrows; removing one removes them', () => {
  const moved = planCanvasEdit(board, { update: [{ id: 'b', y: 400, text: 'Josef i Egypten' }] });
  assert.deepEqual(moved.upserts.map((e) => e.id), ['b', 'c']);
  assert.equal(moved.upserts[0].data.text, 'Josef i Egypten');
  assert.equal(moved.upserts[1].height, 400);

  assert.deepEqual(planCanvasEdit(board, { remove: ['a'] }).deletes.sort(), ['a', 'c']);
});

test('refuses unknown ids and loose arrows', () => {
  assert.throws(() => planCanvasEdit(board, { update: [{ id: 'zz', x: 1 }] }), /zz/);
  assert.throws(() => planCanvasEdit(board, { add: [{ type: 'arrow', from: 'a' }] }), /arrow/);
  assert.throws(() => planCanvasEdit(board, { add: [{ type: 'rectangle' }] }), /x and y/);
});
