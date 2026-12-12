import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { handler } from './http.js';

// A stand-in for Selah's API that records the key each call came with.
async function withServers(run: (mcpUrl: string, keysSeen: string[]) => Promise<void>) {
  const keysSeen: string[] = [];
  const api = createServer((req, res) => {
    keysSeen.push(req.headers.authorization ?? '');
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify([{ id: 3, name: 'Josef', noteCount: 2, workspace: 'bible' }]));
  }).listen(0);
  const mcp = createServer(handler(`http://localhost:${port(api)}`)).listen(0);
  try {
    await run(`http://localhost:${port(mcp)}`, keysSeen);
  } finally {
    api.close();
    mcp.close();
  }
}

const port = (s: Server) => (s.address() as AddressInfo).port;

test('serves the tools over HTTP and passes on each caller’s own key', async () => {
  await withServers(async (url, keysSeen) => {
    for (const key of ['selah_one', 'selah_two']) {
      const client = new Client({ name: 'test', version: '1' });
      await client.connect(
        new StreamableHTTPClientTransport(new URL(`${url}/mcp`), {
          requestInit: { headers: { Authorization: `Bearer ${key}` } },
        }),
      );
      const tools = (await client.listTools()).tools.map((t) => t.name);
      assert.ok(['list_boards', 'read_canvas', 'draw_graph', 'edit_canvas', 'write_note'].every((t) => tools.includes(t)));
      const result = await client.callTool({ name: 'list_boards', arguments: {} });
      assert.match((result.content as { text: string }[])[0].text, /Josef/);
      await client.close();
    }
    assert.deepEqual(keysSeen, ['Bearer selah_one', 'Bearer selah_two']);
  });
});

test('refuses calls without a Selah key, and anything but POST /mcp', async () => {
  await withServers(async (url, keysSeen) => {
    const post = (headers: Record<string, string>) =>
      fetch(`${url}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: '{}' });
    assert.equal((await post({})).status, 401);
    assert.equal((await post({ Authorization: 'Bearer eyJhbGciOi.jwt' })).status, 401);
    assert.equal((await fetch(`${url}/mcp`)).status, 405);
    assert.equal((await fetch(`${url}/other`)).status, 404);
    assert.equal((await fetch(`${url}/health`)).status, 200);
    assert.deepEqual(keysSeen, []);
  });
});

test('refuses a body that is too large', async () => {
  await withServers(async (url) => {
    const res = await fetch(`${url}/mcp`, {
      method: 'POST',
      headers: { Authorization: 'Bearer selah_x', 'Content-Type': 'application/json' },
      body: JSON.stringify({ pad: 'x'.repeat(1_100_000) }),
    });
    assert.equal(res.status, 413);
  });
});
