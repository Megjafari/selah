import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SelahError, describeCanvas, selah } from './selah.js';

test('sends the key and reads JSON', async () => {
  let seen: Request | undefined;
  const api = selah('https://selah.test', 'selah_k', async (input, init) => {
    seen = new Request(input as URL, init);
    return Response.json([{ id: 1 }]);
  });
  assert.deepEqual(await api.get('/api/boards'), [{ id: 1 }]);
  assert.equal(seen?.url, 'https://selah.test/api/boards');
  assert.equal(seen?.headers.get('authorization'), 'Bearer selah_k');
});

test('explains a refused or expired key', async () => {
  const api = selah('https://selah.test', 'selah_k', async () => new Response('', { status: 401 }));
  await assert.rejects(api.get('/api/boards'), (err) => err instanceof SelahError && /expired/.test(err.message));
});

test('describes the canvas by its text and arrows', () => {
  const described = describeCanvas([
    { id: 'a', type: 'rectangle', data: { text: 'Jakob' } },
    { id: 'b', type: 'ellipse', data: { text: 'Josef ' } },
    { id: 'c', type: 'arrow', data: { from: 'a', to: 'b', text: 'far till' } },
    { id: 'd', type: 'arrow', data: { to: 'gone' } },
    { id: 'e', type: 'draw', data: {} },
  ]);
  assert.deepEqual(described.shapes.map((s) => s.text), ['Jakob', 'Josef']);
  assert.deepEqual(described.arrows, [
    { from: 'Jakob', to: 'Josef', label: 'far till' },
    { from: null, to: 'gone', label: '' },
  ]);
  assert.equal(described.penStrokes, 1);
});
