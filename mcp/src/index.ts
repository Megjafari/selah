#!/usr/bin/env node
// Selah's MCP server, run locally by the AI tool over stdio.
//
// Needs SELAH_API_KEY (Selah → Settings → AI tools) and SELAH_API_URL (the
// address of Selah's API, e.g. https://api.example.com). For the hosted
// version, see http.ts.

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { selah } from './selah.js';
import { createServer } from './server.js';

const key = process.env.SELAH_API_KEY;
const url = process.env.SELAH_API_URL;
if (!key?.startsWith('selah_') || !url) {
  console.error('Set SELAH_API_KEY (a key from Selah → Settings → AI tools) and SELAH_API_URL.');
  process.exit(1);
}

await createServer(selah(url, key)).connect(new StdioServerTransport());
