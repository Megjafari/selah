#!/usr/bin/env node
// Selah's MCP server, hosted: AI tools connect to POST /mcp with their Selah
// key as "Authorization: Bearer selah_…". The key is passed on to Selah's
// API, which checks it; this server keeps no keys or state of its own.
//
// Needs SELAH_API_URL (Selah's API, e.g. http://backend:8080 in Docker).
// PORT defaults to 8080.

import { createServer as createHttpServer, IncomingMessage, ServerResponse } from 'node:http';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { selah } from './selah.js';
import { createServer } from './server.js';

const MAX_BODY = 1_000_000;

export function handler(apiUrl: string) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    const path = new URL(req.url ?? '/', 'http://x').pathname;
    if (path === '/health') return send(res, 200, { ok: true });
    if (path !== '/mcp') return send(res, 404, { error: 'Not found' });
    // Stateless: no sessions to resume or end.
    if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' }, { Allow: 'POST' });

    const auth = req.headers.authorization ?? '';
    if (!auth.startsWith('Bearer selah_')) {
      return send(res, 401, { error: 'Send a Selah key (Settings → AI tools) as "Authorization: Bearer selah_…".' });
    }

    let body: unknown;
    try {
      body = JSON.parse(await readBody(req));
    } catch (err) {
      return err instanceof TooLarge ? send(res, 413, { error: 'Request too large' }) : send(res, 400, { error: 'Send JSON' });
    }

    // A server per request, so one caller's key never serves another's.
    const server = createServer(selah(apiUrl, auth.slice('Bearer '.length).trim()));
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch {
      if (!res.headersSent) send(res, 500, { error: 'Something went wrong' });
    }
  };
}

class TooLarge extends Error {}

async function readBody(req: IncomingMessage): Promise<string> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new TooLarge();
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function send(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers }).end(JSON.stringify(body));
}

// Started directly (not imported by the tests).
if (import.meta.url === `file://${process.argv[1]}`) {
  const apiUrl = process.env.SELAH_API_URL;
  if (!apiUrl) {
    console.error('Set SELAH_API_URL, the address of Selah’s API.');
    process.exit(1);
  }
  const port = Number(process.env.PORT ?? 8080);
  createHttpServer(handler(apiUrl)).listen(port, () => console.log(`Selah MCP listening on :${port}/mcp`));
}
