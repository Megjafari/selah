import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { Selah } from './selah.js';
import { createServer } from './server.js';

// An AI client talking to the tools, over a fake Selah that records calls.
async function connect(answers: Record<string, unknown>) {
  const calls: string[] = [];
  const bodies: unknown[] = [];
  const answer = (method: string, path: string, body?: unknown) => {
    calls.push(`${method} ${path}`);
    if (body !== undefined) bodies.push(body);
    return Promise.resolve(answers[`${method} ${path}`] as never);
  };
  const api: Selah = {
    get: (path) => answer('GET', path),
    post: (path, body) => answer('POST', path, body),
    put: (path, body) => answer('PUT', path, body),
    delete: (path) => answer('DELETE', path),
  };
  const [a, b] = InMemoryTransport.createLinkedPair();
  await createServer(api).connect(a);
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(b);
  return { client, calls, bodies };
}

test('changing a note keeps its passage and text unless told otherwise', async () => {
  const note = { id: 4, content: 'Nåd', book: 'JHN', chapter: 3, startVerse: 16, endVerse: 16, boards: [] };
  const { client, bodies } = await connect({ 'GET /api/notes/4': note, 'PUT /api/notes/4': note });

  await client.callTool({ name: 'write_note', arguments: { id: 4, boardIds: [2] } });

  assert.deepEqual(bodies[0], {
    content: 'Nåd', kind: undefined, attribution: undefined, boardIds: [2],
    book: 'JHN', chapter: 3, startVerse: 16, endVerse: 16, libraryBookId: undefined, location: undefined,
  });
});

test('marks a chapter read only when it is not already', async () => {
  const { client, calls } = await connect({ 'GET /api/readingprogress': [{ book: 'JHN', chapter: 3 }] });

  await client.callTool({ name: 'set_chapter_read', arguments: { book: 'jhn', chapter: 3 } });
  await client.callTool({ name: 'set_chapter_read', arguments: { book: 'JHN', chapter: 4 } });

  assert.deepEqual(calls.filter((c) => c.startsWith('POST')), ['POST /api/readingprogress/toggle']);
});

test('edits the canvas in one save', async () => {
  const { client, calls, bodies } = await connect({ 'GET /api/boards/2/elements': [] });

  const result = await client.callTool({
    name: 'edit_canvas',
    arguments: { boardId: 2, add: [{ type: 'text', x: 0, y: 0, text: 'Rubrik' }] },
  });

  assert.equal(result.isError, undefined);
  assert.deepEqual(calls, ['GET /api/boards/2/elements', 'PUT /api/boards/2/elements']);
  assert.equal((bodies[0] as { upserts: unknown[] }).upserts.length, 1);
});
