#!/usr/bin/env node
// Selah's MCP server: lets an AI tool such as Claude read your notes and
// boards in Selah and draw maps (characters, places, ideas) on a canvas.
//
// Needs SELAH_API_KEY (Selah → Settings → AI tools) and SELAH_API_URL (the
// address of Selah's API, e.g. https://api.example.com).

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { CanvasElement, SelahError, describeCanvas, selah } from './selah.js';

const key = process.env.SELAH_API_KEY;
const url = process.env.SELAH_API_URL;
if (!key?.startsWith('selah_') || !url) {
  console.error('Set SELAH_API_KEY (a key from Selah → Settings → AI tools) and SELAH_API_URL.');
  process.exit(1);
}
const api = selah(url, key);

const server = new McpServer({ name: 'selah', version: '0.1.0' });

// Tool results are JSON text; Selah's errors come back as tool errors the
// AI can read and explain.
const run = async (work: () => Promise<unknown>) => {
  try {
    return { content: [{ type: 'text' as const, text: JSON.stringify(await work(), null, 2) }] };
  } catch (err) {
    const message = err instanceof SelahError ? err.message : `Could not reach Selah: ${String(err)}`;
    return { content: [{ type: 'text' as const, text: message }], isError: true };
  }
};

const boardId = z.number().int().positive().describe('The board id, from list_boards.');

server.registerTool(
  'list_boards',
  {
    title: 'List boards',
    description: "The user's boards (canvases) in Selah, with their ids and how many notes each has.",
    annotations: { readOnlyHint: true },
  },
  () =>
    run(async () => {
      const boards = await api.get<
        { id: number; name: string; description?: string; noteCount: number; workspace: string; book?: string }[]
      >('/api/boards');
      return boards.map(({ id, name, description, noteCount, workspace, book }) => ({
        id, name, description, noteCount, workspace, book,
      }));
    }),
);

server.registerTool(
  'read_notes',
  {
    title: 'Read notes',
    description:
      "The user's notes in Selah: reflections and quotes, with the Bible passage or book they belong to. Give a boardId for the notes on one board, or search with q.",
    inputSchema: {
      boardId: boardId.optional(),
      q: z.string().max(200).optional().describe('Only notes containing this text.'),
    },
    annotations: { readOnlyHint: true },
  },
  ({ boardId, q }) =>
    run(async () => {
      const query = new URLSearchParams();
      if (boardId) query.set('boardId', String(boardId));
      if (q) query.set('q', q);
      const notes = await api.get<
        {
          id: number; kind: string; content: string; attribution?: string; book?: string;
          chapter?: number; startVerse?: number; endVerse?: number; libraryBookTitle?: string; location?: string;
        }[]
      >(`/api/notes?${query}`);
      return notes.map((n) => ({
        id: n.id,
        kind: n.kind,
        content: n.content,
        attribution: n.attribution,
        passage: n.book
          ? `${n.book} ${n.chapter}:${n.startVerse}${n.endVerse && n.endVerse !== n.startVerse ? `-${n.endVerse}` : ''}`
          : undefined,
        libraryBook: n.libraryBookTitle ? `${n.libraryBookTitle}${n.location ? `, ${n.location}` : ''}` : undefined,
      }));
    }),
);

server.registerTool(
  'read_canvas',
  {
    title: 'Read canvas',
    description:
      "What is drawn on a board's canvas: the text in each shape and the arrows between them. Read it before drawing, so you do not draw what is already there.",
    inputSchema: { boardId },
    annotations: { readOnlyHint: true },
  },
  ({ boardId }) => run(async () => describeCanvas(await api.get<CanvasElement[]>(`/api/boards/${boardId}/elements`))),
);

server.registerTool(
  'draw_graph',
  {
    title: 'Draw a map',
    description:
      'Draws a map on a board\'s canvas: each node becomes a box with its label, each edge an arrow between two boxes with an optional label (e.g. "father of", "sent to"). Selah lays it out and puts it beside what is already there; it never changes or removes anything. Use it for character maps, family trees, places and journeys, or how ideas connect. Keep labels short.',
    inputSchema: {
      boardId,
      nodes: z
        .array(
          z.object({
            id: z.string().min(1).describe('Your own id for the node, used by edges.'),
            label: z.string().min(1).max(200).describe('Text in the box, e.g. a name.'),
          }),
        )
        .min(1)
        .max(200),
      edges: z
        .array(
          z.object({
            from: z.string().describe('Id of the node the arrow starts at.'),
            to: z.string().describe('Id of the node the arrow points to.'),
            label: z.string().max(200).optional().describe('Text on the arrow.'),
          }),
        )
        .max(300)
        .default([]),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  },
  ({ boardId, nodes, edges }) =>
    run(async () => {
      const created = await api.post<{ type: string }[]>(`/api/boards/${boardId}/graph`, { nodes, edges });
      const boxes = created.filter((e) => e.type !== 'arrow').length;
      return { drawn: `${boxes} boxes and ${created.length - boxes} arrows on board ${boardId}.` };
    }),
);

await server.connect(new StdioServerTransport());
