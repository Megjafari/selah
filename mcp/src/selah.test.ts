import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SelahError, selah } from './selah.js';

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

test('reads an empty answer, e.g. after a delete', async () => {
  const api = selah('https://selah.test', 'selah_k', async () => new Response(null, { status: 204 }));
  assert.equal(await api.delete('/api/notes/4'), undefined);
});

test('tells how to get a full-access key when a change is refused', async () => {
  const api = selah('https://selah.test', 'selah_k', async () => new Response('', { status: 403 }));
  await assert.rejects(api.put('/api/notes/4', {}), (err) => err instanceof SelahError && /Full access/.test(err.message));
});
