// The tools an AI sees, for one Selah key. Used by the local (stdio) and the
// hosted (HTTP) server alike. Reading tools and draw_graph work with every
// key; the others change or delete, and need a key with full access.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { Selah, SelahError } from './selah.js';
import {
  COLORS,
  CanvasElement,
  FILLS,
  FONT_SIZES,
  LINE_STYLES,
  SHAPES,
  describeCanvas,
  planCanvasEdit,
} from './canvas.js';

interface Note {
  id: number;
  workspace: string;
  kind: string;
  content: string;
  attribution?: string;
  book?: string;
  chapter?: number;
  startVerse?: number;
  endVerse?: number;
  libraryBookId?: number;
  libraryBookTitle?: string;
  location?: string;
  boards: { id: number; name: string }[];
}

const passageOf = (n: Pick<Note, 'book' | 'chapter' | 'startVerse' | 'endVerse'>) =>
  n.book
    ? `${n.book} ${n.chapter}:${n.startVerse}${n.endVerse && n.endVerse !== n.startVerse ? `-${n.endVerse}` : ''}`
    : undefined;

// Shared by the tools.
const id = (what: string) => z.number().int().positive().describe(`The ${what} id.`);
const boardId = id('board').describe('The board id, from list_boards.');
const book = z
  .string()
  .regex(/^[1-3]?[A-Za-z]{2,3}$/)
  .transform((b) => b.toUpperCase())
  .describe('Bible book as a three-letter code: GEN, EXO, RUT, 1SA, PSA, ISA, MAT, JHN, ACT, ROM, 1CO, REV...');
const chapter = z.number().int().min(1).max(150);
const verse = z.number().int().min(1).max(200);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('A date, YYYY-MM-DD.');
const read = { readOnlyHint: true } as const;
const adds = { readOnlyHint: false, destructiveHint: false, idempotentHint: false } as const;
const changes = { readOnlyHint: false, destructiveHint: true, idempotentHint: false } as const;
const FULL = ' Needs a key with full access.';

export function createServer(api: Selah): McpServer {
  const server = new McpServer({ name: 'selah', version: '0.2.0' });

  // Tool results are JSON text; Selah's errors come back as tool errors the
  // AI can read and explain.
  const run = async (work: () => Promise<unknown>) => {
    try {
      return { content: [{ type: 'text' as const, text: JSON.stringify(await work(), null, 2) }] };
    } catch (err) {
      const message =
        err instanceof SelahError || err instanceof Error ? err.message : `Could not reach Selah: ${String(err)}`;
      return { content: [{ type: 'text' as const, text: message }], isError: true };
    }
  };

  // ---- Boards and notes ----

  server.registerTool(
    'list_boards',
    {
      title: 'List boards',
      description: "The user's boards (canvases) in Selah, with their ids and how many notes each has.",
      annotations: read,
    },
    () =>
      run(async () => {
        const boards = await api.get<
          { id: number; name: string; description?: string; noteCount: number; workspace: string; kind: string; book?: string }[]
        >('/api/boards');
        return boards.map(({ id, name, description, noteCount, workspace, kind, book }) => ({
          id, name, description, noteCount, workspace, kind, book,
        }));
      }),
  );

  server.registerTool(
    'read_notes',
    {
      title: 'Read notes',
      description:
        "The user's notes in Selah: reflections and quotes, with the Bible passage or library book they belong to and the boards they are on. Filters combine; with none, all notes, newest first.",
      inputSchema: {
        boardId: boardId.optional(),
        q: z.string().max(200).optional().describe('Only notes containing this text.'),
        book: book.optional(),
        chapter: chapter.optional(),
        kind: z.enum(['reflection', 'quote']).optional(),
        workspace: z.enum(['bible', 'library', 'shared']).optional(),
        libraryBookId: id('library book').optional(),
      },
      annotations: read,
    },
    (filters) =>
      run(async () => {
        const query = new URLSearchParams();
        for (const [key, value] of Object.entries(filters)) if (value !== undefined) query.set(key, String(value));
        const notes = await api.get<Note[]>(`/api/notes?${query}`);
        return notes.map((n) => ({
          id: n.id,
          kind: n.kind,
          content: n.content,
          attribution: n.attribution,
          passage: passageOf(n),
          libraryBook: n.libraryBookTitle
            ? { id: n.libraryBookId, title: n.libraryBookTitle, location: n.location }
            : undefined,
          boards: n.boards,
        }));
      }),
  );

  server.registerTool(
    'write_note',
    {
      title: 'Write a note',
      description:
        'Makes a note, or changes one when given its id (fields left out stay as they are). A note can be on a Bible passage (book, chapter, verses), on a library book, or standalone, and on any of the user\'s boards. A note on a passage or library book also lands on that book\'s board.' +
        FULL,
      inputSchema: {
        id: id('note').optional().describe('Leave out to make a new note.'),
        content: z.string().min(1).max(10000).optional().describe('The text. Needed for a new note.'),
        kind: z.enum(['reflection', 'quote']).optional(),
        attribution: z.string().max(200).optional().describe('Who said it, for a quote. "" clears it.'),
        passage: z
          .object({ book, chapter, startVerse: verse, endVerse: verse.optional() })
          .nullable()
          .optional()
          .describe('The Bible passage; null makes the note standalone.'),
        libraryBookId: id('library book').nullable().optional().describe('A book from read_library; null unties it.'),
        location: z.string().max(100).optional().describe('Where in the library book, e.g. "p. 42".'),
        boardIds: z.array(boardId).max(50).optional().describe('The boards it is on (replaces the list when changing).'),
      },
      annotations: changes,
    },
    ({ id, content, kind, attribution, passage, libraryBookId, location, boardIds }) =>
      run(async () => {
        if (!id) {
          if (!content) throw new Error('A new note needs content.');
          const created = await api.post<Note>('/api/notes', {
            content, kind, attribution, boardIds, libraryBookId: libraryBookId ?? undefined, location,
            ...(passage ? { ...passage, endVerse: passage.endVerse ?? passage.startVerse } : {}),
          });
          return { made: { id: created.id, passage: passageOf(created), boards: created.boards } };
        }
        // Selah replaces the source and text as sent, so start from the note as it is.
        const note = await api.get<Note>(`/api/notes/${id}`);
        const source =
          passage === null || (libraryBookId !== undefined && libraryBookId !== null)
            ? {}
            : passage
              ? { ...passage, endVerse: passage.endVerse ?? passage.startVerse }
              : { book: note.book, chapter: note.chapter, startVerse: note.startVerse, endVerse: note.endVerse };
        const library =
          libraryBookId === null || passage
            ? {}
            : { libraryBookId: libraryBookId ?? note.libraryBookId, location: location ?? note.location };
        const updated = await api.put<Note>(`/api/notes/${id}`, {
          content: content ?? note.content, kind, attribution, boardIds, ...source, ...library,
        });
        return { changed: { id: updated.id, passage: passageOf(updated), boards: updated.boards } };
      }),
  );

  server.registerTool(
    'delete_note',
    {
      title: 'Delete a note',
      description: 'Deletes a note for good, from every board it is on.' + FULL,
      inputSchema: { id: id('note') },
      annotations: { ...changes, idempotentHint: true },
    },
    ({ id }) => run(async () => (await api.delete(`/api/notes/${id}`), { deleted: `note ${id}` })),
  );

  server.registerTool(
    'write_board',
    {
      title: 'Make or rename a board',
      description: 'Makes a board (a canvas for notes and drawings), or renames one when given its id.' + FULL,
      inputSchema: {
        id: boardId.optional().describe('Leave out to make a new board.'),
        name: z.string().min(1).max(100),
        description: z.string().max(500).optional(),
        workspace: z
          .enum(['bible', 'library', 'shared'])
          .optional()
          .describe('Where a new board lives: bible, library or shared (both; the default).'),
      },
      annotations: changes,
    },
    ({ id, name, description, workspace }) =>
      run(async () =>
        id
          ? { changed: await api.put(`/api/boards/${id}`, { name, description }) }
          : { made: await api.post('/api/boards', { name, description, workspace }) },
      ),
  );

  server.registerTool(
    'delete_board',
    {
      title: 'Delete a board',
      description: 'Deletes a board and its drawings. The notes on it are kept.' + FULL,
      inputSchema: { id: boardId },
      annotations: { ...changes, idempotentHint: true },
    },
    ({ id }) => run(async () => (await api.delete(`/api/boards/${id}`), { deleted: `board ${id}` })),
  );

  // ---- Canvas ----

  server.registerTool(
    'read_canvas',
    {
      title: 'Read canvas',
      description:
        "Everything on a board's canvas: each shape and text with its id, place (x, y: top-left; y grows downward), size, text and colours; the arrows and which shapes they join; the note cards and where they sit; and `area`, the part of the canvas in use. Read it before drawing or editing, so new things go beside what is there and changes point at the right ids.",
      inputSchema: { boardId },
      annotations: read,
    },
    ({ boardId }) =>
      run(async () => {
        const [elements, layout, notes] = await Promise.all([
          api.get<CanvasElement[]>(`/api/boards/${boardId}/elements`),
          api.get<{ noteId: number; x: number; y: number }[]>(`/api/boards/${boardId}/layout`),
          api.get<Note[]>(`/api/notes?boardId=${boardId}`),
        ]);
        const place = new Map(layout.map((p) => [p.noteId, p]));
        return {
          ...describeCanvas(elements),
          // Cards are 240 wide and about 180 high.
          noteCards: notes.map((n) => ({
            noteId: n.id,
            x: place.get(n.id)?.x,
            y: place.get(n.id)?.y,
            passage: passageOf(n),
            content: n.content.length > 120 ? `${n.content.slice(0, 120)}…` : n.content,
          })),
        };
      }),
  );

  server.registerTool(
    'draw_graph',
    {
      title: 'Draw a map',
      description:
        'Draws a map on a board\'s canvas: each node becomes a shape with its label, each edge an arrow between two shapes with an optional label (e.g. "father of", "sent to"). Selah lays it out and puts it beside what is already there, under the title; it never changes or removes anything, and the board opens on the new map when it is next opened or reloaded. ' +
        'Pick the layout that fits: tree for family trees and hierarchies (parent → child), flow for journeys, timelines and stories in order, force for webs of related ideas. ' +
        'Make it readable: give it a title, use shapes and colours to tell kinds apart (e.g. people rectangles, places ellipses, events diamonds; one colour per family or group), dashed edges for weaker or spiritual links, and put a short second line in a label with \\n (e.g. "Ruth\\nRuth 1:16"). Keep labels short. ' +
        'To place things exactly, or to change a map afterwards, use edit_canvas.',
      inputSchema: {
        boardId,
        title: z.string().max(200).optional().describe('A heading above the map, e.g. "Abraham\'s journey".'),
        layout: z
          .enum(['tree', 'flow', 'force'])
          .default('force')
          .describe('tree: top to bottom. flow: left to right. force: a web.'),
        nodes: z
          .array(
            z.object({
              id: z.string().min(1).describe('Your own id for the node, used by edges.'),
              label: z.string().min(1).max(200).describe('Text in the shape, e.g. a name; \\n starts a second line.'),
              shape: z.enum(['rectangle', 'ellipse', 'diamond']).optional(),
              color: z.enum(COLORS).optional().describe('Outline and a soft fill.'),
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
              style: z.enum(LINE_STYLES).optional(),
            }),
          )
          .max(300)
          .default([]),
      },
      annotations: adds,
    },
    ({ boardId, title, layout, nodes, edges }) =>
      run(async () => {
        const created = await api.post<{ type: string }[]>(`/api/boards/${boardId}/graph`, { title, layout, nodes, edges });
        const arrows = created.filter((e) => e.type === 'arrow').length;
        return { drawn: `${nodes.length} shapes and ${arrows} arrows on board ${boardId}; opening or reloading the board shows them.` };
      }),
  );

  const style = {
    text: z.string().max(2000).optional().describe('Text in the shape or text box; \\n starts a new line.'),
    color: z.enum(COLORS).optional().describe('Outline and text colour.'),
    fill: z.enum(FILLS).optional().describe('A soft fill, or none.'),
    lineStyle: z.enum(LINE_STYLES).optional(),
    fontSize: z.enum(FONT_SIZES).optional().describe('sm 14px, md 18px, lg 26px, xl 38px.'),
  };
  const box = {
    x: z.number().min(-1e6).max(1e6).optional(),
    y: z.number().min(-1e6).max(1e6).optional(),
    width: z.number().min(1).max(1e5).optional(),
    height: z.number().min(1).max(1e5).optional(),
  };

  server.registerTool(
    'edit_canvas',
    {
      title: 'Edit the canvas',
      description:
        "Adds, changes and removes things on a board's canvas in one step, placed exactly where you say (x, y: top-left corner; y grows downward). Use read_canvas first for ids and free space. " +
        'Add text boxes (headings, explanations, verses), rectangles, ellipses, diamonds and arrows; an arrow joins two shapes by id, or by the `ref` you gave a shape added in the same call, and follows them when they move. ' +
        'Change a shape\'s text, place, size, colour or line style by id; removing a shape also removes its arrows. Good for annotating a map, grouping with a large filled rectangle behind shapes, or tidying a layout.' +
        FULL,
      inputSchema: {
        boardId,
        add: z
          .array(
            z.object({
              type: z.enum([...SHAPES, 'arrow']),
              ref: z.string().max(50).optional().describe('Your name for it, so arrows in this call can point at it.'),
              ...box,
              ...style,
              from: z.string().optional().describe('Arrows: the shape it starts at (id or ref).'),
              to: z.string().optional().describe('Arrows: the shape it points to (id or ref).'),
            }),
          )
          .max(300)
          .default([]),
        update: z
          .array(z.object({ id: z.string().describe('From read_canvas.'), ...box, ...style }))
          .max(300)
          .default([]),
        remove: z.array(z.string()).max(300).default([]).describe('Ids to remove.'),
      },
      annotations: changes,
    },
    ({ boardId, add, update, remove }) =>
      run(async () => {
        const current = await api.get<CanvasElement[]>(`/api/boards/${boardId}/elements`);
        const { upserts, deletes, refs } = planCanvasEdit(current, { add, update, remove });
        await api.put(`/api/boards/${boardId}/elements`, { upserts, deletes });
        return {
          done: `${add.length} added, ${update.length} changed, ${deletes.length} removed on board ${boardId}; reloading the board shows it.`,
          ids: refs,
        };
      }),
  );

  server.registerTool(
    'move_note_cards',
    {
      title: 'Move note cards',
      description:
        "Moves note cards on a board's canvas (cards are 240 wide and about 180 high), e.g. to sit beside the part of a map they belong to. Notes must already be on the board (write_note boardIds puts them there)." +
        FULL,
      inputSchema: {
        boardId,
        positions: z
          .array(z.object({ noteId: id('note'), x: z.number().min(-1e6).max(1e6), y: z.number().min(-1e6).max(1e6) }))
          .min(1)
          .max(500),
      },
      annotations: { ...changes, idempotentHint: true },
    },
    ({ boardId, positions }) =>
      run(async () => (await api.put(`/api/boards/${boardId}/layout`, { positions }), { moved: positions.length })),
  );

  // ---- Bible, highlights and reading ----

  server.registerTool(
    'read_passage',
    {
      title: 'Read a Bible passage',
      description: 'The text of a Bible chapter, or some of its verses, to quote or to check a map against.',
      inputSchema: {
        book,
        chapter,
        fromVerse: verse.optional(),
        toVerse: verse.optional(),
        translation: z.enum(['kjv', 'skb']).default('kjv').describe('kjv: King James (English). skb: Svenska Kärnbibeln (Swedish).'),
      },
      annotations: read,
    },
    ({ book, chapter, fromVerse, toVerse, translation }) =>
      run(async () => {
        const text = await api.get<{ reference: string; copyright: string; verses: { verse: number; text: string }[] }>(
          `/api/bible/${book}/${chapter}?translation=${translation}`,
        );
        const from = fromVerse ?? 1;
        const to = toVerse ?? fromVerse ?? Infinity;
        return {
          reference: text.reference,
          verses: text.verses.filter((v) => v.verse >= from && v.verse <= to),
          copyright: text.copyright,
        };
      }),
  );

  server.registerTool(
    'read_highlights',
    {
      title: 'Read highlights',
      description: 'Verses the user has marked in the Bible reader, with their colours. Give book and chapter for one chapter.',
      inputSchema: { book: book.optional(), chapter: chapter.optional() },
      annotations: read,
    },
    ({ book, chapter }) =>
      run(() => api.get(book && chapter ? `/api/highlights?book=${book}&chapter=${chapter}` : '/api/highlights')),
  );

  const highlightColor = z.enum(['yellow', 'green', 'blue', 'pink', 'purple']);
  server.registerTool(
    'write_highlight',
    {
      title: 'Highlight verses',
      description: 'Marks verses in the Bible reader with a colour, or changes a highlight when given its id.' + FULL,
      inputSchema: {
        id: id('highlight').optional(),
        color: highlightColor,
        book,
        chapter,
        startVerse: verse,
        endVerse: verse.optional(),
      },
      annotations: changes,
    },
    ({ id, endVerse, ...h }) =>
      run(async () => {
        const body = { ...h, endVerse: endVerse ?? h.startVerse };
        return id ? { changed: await api.put(`/api/highlights/${id}`, body) } : { made: await api.post('/api/highlights', body) };
      }),
  );

  server.registerTool(
    'delete_highlight',
    {
      title: 'Remove a highlight',
      description: 'Removes a highlight, by its id from read_highlights.' + FULL,
      inputSchema: { id: id('highlight') },
      annotations: { ...changes, idempotentHint: true },
    },
    ({ id }) => run(async () => (await api.delete(`/api/highlights/${id}`), { deleted: `highlight ${id}` })),
  );

  server.registerTool(
    'read_reading_progress',
    {
      title: 'Read reading progress',
      description: 'How much of the Bible the user has read (Old and New Testament), and which chapters, with when.',
      annotations: read,
    },
    () =>
      run(async () => {
        const [stats, chapters] = await Promise.all([
          api.get('/api/readingprogress/full-stats'),
          api.get<{ book: string; chapter: number; readAt: string }[]>('/api/readingprogress'),
        ]);
        return { stats, chaptersRead: chapters };
      }),
  );

  server.registerTool(
    'set_chapter_read',
    {
      title: 'Mark a chapter read',
      description: 'Marks a Bible chapter read or unread in the user\'s reading progress.' + FULL,
      inputSchema: { book, chapter, read: z.boolean().default(true) },
      annotations: { ...changes, idempotentHint: true },
    },
    ({ book, chapter, read }) =>
      run(async () => {
        // Selah toggles, so only toggle when the chapter is not already as asked.
        const chapters = await api.get<{ book: string; chapter: number }[]>('/api/readingprogress');
        const isRead = chapters.some((c) => c.book.toUpperCase() === book && c.chapter === chapter);
        if (isRead !== read) await api.post('/api/readingprogress/toggle', { book, chapter });
        return { [`${book} ${chapter}`]: read ? 'read' : 'unread' };
      }),
  );

  // ---- Plans ----

  server.registerTool(
    'read_plans',
    {
      title: 'Read reading plans',
      description:
        "The user's reading plans and the ready-made templates; with a planId, that plan's readings day by day (ids, done or not) and its progress.",
      inputSchema: { planId: id('plan').optional() },
      annotations: read,
    },
    ({ planId }) =>
      run(async () => {
        if (!planId) {
          const [plans, templates] = await Promise.all([api.get('/api/plans'), api.get('/api/plans/templates')]);
          return { plans, templates };
        }
        const [plan, readings, progress] = await Promise.all([
          api.get(`/api/plans/${planId}`),
          api.get(`/api/readings/plan/${planId}`),
          api.get(`/api/plans/${planId}/progress`),
        ]);
        return { plan, progress, readings };
      }),
  );

  server.registerTool(
    'create_plan',
    {
      title: 'Make a reading plan',
      description:
        'Makes a reading plan: from a template (templateId from read_plans), or your own with a title and readings (book, chapters, day).' +
        FULL,
      inputSchema: {
        startDate: date,
        templateId: z.string().optional(),
        title: z.string().max(200).optional(),
        description: z.string().max(1000).optional(),
        readings: z
          .array(z.object({ book, startChapter: chapter, endChapter: chapter.optional(), dayNumber: z.number().int().min(1).max(3650) }))
          .max(1500)
          .default([]),
      },
      annotations: adds,
    },
    ({ startDate, templateId, title, description, readings }) =>
      run(async () => {
        if (templateId) return { made: await api.post('/api/plans/from-template', { templateId, startDate }) };
        if (!title) throw new Error('Give a templateId, or a title for your own plan.');
        const plan = await api.post<{ id: number }>('/api/plans', { title, description, startDate });
        for (const r of readings)
          await api.post('/api/readings', { planId: plan.id, ...r, endChapter: r.endChapter ?? r.startChapter });
        return { made: plan, readings: readings.length };
      }),
  );

  server.registerTool(
    'set_reading_done',
    {
      title: 'Tick off a plan reading',
      description: 'Marks one reading of a plan done or not done, by its id from read_plans.' + FULL,
      inputSchema: { planId: id('plan'), readingId: id('reading'), done: z.boolean().default(true) },
      annotations: { ...changes, idempotentHint: true },
    },
    ({ planId, readingId, done }) =>
      run(async () => {
        const readings = await api.get<{ id: number; isRead: boolean }[]>(`/api/readings/plan/${planId}`);
        const reading = readings.find((r) => r.id === readingId);
        if (!reading) throw new Error(`Reading ${readingId} is not in plan ${planId}.`);
        if (reading.isRead !== done) await api.put(`/api/readings/${readingId}/toggle`, {});
        return { reading: readingId, done };
      }),
  );

  server.registerTool(
    'delete_plan',
    {
      title: 'Delete a reading plan',
      description: 'Deletes a reading plan and its readings.' + FULL,
      inputSchema: { id: id('plan') },
      annotations: { ...changes, idempotentHint: true },
    },
    ({ id }) => run(async () => (await api.delete(`/api/plans/${id}`), { deleted: `plan ${id}` })),
  );

  // ---- Library ----

  const status = z.enum(['wantToRead', 'reading', 'finished']);

  server.registerTool(
    'read_library',
    {
      title: 'Read the library',
      description: "The books on the user's shelves (want to read, reading, finished), with ids, authors and ratings.",
      inputSchema: { status: status.optional() },
      annotations: read,
    },
    ({ status }) =>
      run(async () => {
        const books = await api.get<
          { id: number; title: string; authors?: string; status: string; rating?: number; firstPublishYear?: number; pageCount?: number }[]
        >(`/api/library/books${status ? `?status=${status}` : ''}`);
        return books.map(({ id, title, authors, status, rating, firstPublishYear, pageCount }) => ({
          id, title, authors, status, rating, firstPublishYear, pageCount,
        }));
      }),
  );

  server.registerTool(
    'search_books',
    {
      title: 'Search for books',
      description: 'Finds books by title, author, publisher or ISBN, to recommend or to add to the library with add_library_book.',
      inputSchema: { q: z.string().min(2).max(200) },
      annotations: read,
    },
    ({ q }) => run(() => api.get(`/api/library/search?q=${encodeURIComponent(q)}`)),
  );

  server.registerTool(
    'add_library_book',
    {
      title: 'Add a book to the library',
      description:
        'Puts a book on one of the user\'s shelves. Pass on the fields search_books gave (key as openLibraryKey, googleBooksId, coverId, coverUrl...) so it gets its cover and details.' +
        FULL,
      inputSchema: {
        title: z.string().min(1).max(300),
        authors: z.string().max(500).optional().describe('Comma-separated.'),
        status: status.default('wantToRead'),
        rating: z.number().min(0).max(5).optional(),
        openLibraryKey: z.string().max(100).optional(),
        googleBooksId: z.string().max(100).optional(),
        coverId: z.number().int().optional(),
        coverUrl: z.string().url().max(1000).optional(),
        firstPublishYear: z.number().int().optional(),
        pageCount: z.number().int().optional(),
        publisher: z.string().max(300).optional(),
        description: z.string().max(5000).optional(),
      },
      annotations: adds,
    },
    (book) => run(async () => ({ added: await api.post('/api/library/books', book) })),
  );

  server.registerTool(
    'update_library_book',
    {
      title: 'Move or rate a library book',
      description: 'Moves a library book to another shelf, rates it, or fixes its title or authors.' + FULL,
      inputSchema: {
        id: id('library book'),
        status: status.optional(),
        rating: z.number().min(0).max(5).nullable().optional().describe('null clears it.'),
        title: z.string().min(1).max(300).optional(),
        authors: z.string().max(500).optional(),
      },
      annotations: changes,
    },
    ({ id, ...change }) =>
      run(async () => {
        const book = await api.get<{ title: string; authors?: string; status: string; rating?: number }>(`/api/library/books/${id}`);
        const next = {
          title: change.title ?? book.title,
          authors: change.authors ?? book.authors,
          status: change.status ?? book.status,
          rating: change.rating === undefined ? book.rating : change.rating,
        };
        return { changed: await api.put(`/api/library/books/${id}`, next) };
      }),
  );

  server.registerTool(
    'delete_library_book',
    {
      title: 'Remove a library book',
      description: 'Takes a book off the user\'s shelves.' + FULL,
      inputSchema: { id: id('library book') },
      annotations: { ...changes, idempotentHint: true },
    },
    ({ id }) => run(async () => (await api.delete(`/api/library/books/${id}`), { deleted: `library book ${id}` })),
  );

  return server;
}
