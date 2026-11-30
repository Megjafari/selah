import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map, shareReplay } from 'rxjs';
import { environment } from '../../environments/environment';
import { CanvasElement } from '../boards/canvas/canvas-elements';

export type NoteKind = 'reflection' | 'quote';
export type NoteWorkspace = 'bible' | 'library' | 'shared';
export type BoardKind = 'board' | 'book';

export interface NoteBoard {
  id: number;
  name: string;
}

export interface Note {
  id: number;
  workspace: NoteWorkspace;
  kind: NoteKind;
  content: string;
  attribution: string | null;
  book: string | null;
  chapter: number | null;
  startVerse: number | null;
  endVerse: number | null;
  // Library notes can be on a book in the user's library, at a place in it.
  libraryBookId?: number | null;
  libraryBookTitle?: string | null;
  location?: string | null;
  createdAt: string;
  updatedAt: string | null;
  boards: NoteBoard[];
}

export interface LibrarySource {
  libraryBookId: number;
  location: string;
}

export interface BibleReference {
  book: string;
  chapter: number;
  startVerse: number;
  endVerse: number;
}

export interface NoteInput {
  // Only used when creating; a note keeps its workspace.
  workspace?: NoteWorkspace;
  content: string;
  kind: NoteKind;
  attribution: string;
  boardIds: number[];
  reference: BibleReference | null;
  // Replaced as sent on update, like the reference.
  librarySource?: LibrarySource | null;
}

export interface NoteQuery {
  workspace?: NoteWorkspace;
  book?: string;
  chapter?: number;
  boardId?: number;
  kind?: NoteKind;
  q?: string;
  libraryBookId?: number;
}

export interface Board {
  id: number;
  name: string;
  description: string | null;
  createdAt: string;
  noteCount: number;
  workspace: NoteWorkspace;
  kind: BoardKind;
  // For book boards: the book (a USFM id such as ROM for the Bible),
  // or the library book's id.
  book: string | null;
  libraryBookId?: number | null;
}

export interface BoardQuery {
  workspace?: NoteWorkspace;
  kind?: BoardKind;
}

export interface CardPosition {
  noteId: number;
  x: number;
  y: number;
}

export interface BoardInput {
  name: string;
  description: string;
  // Only used when creating; defaults to shared.
  workspace?: NoteWorkspace;
}

export interface BibleBook {
  id: string;
  name: string;
}

@Injectable({ providedIn: 'root' })
export class NotesApi {
  private http = inject(HttpClient);
  private base = environment.apiUrl;

  // Books of the Bible in canonical order, loaded once.
  readonly bibleBooks$: Observable<BibleBook[]> = this.http
    .get<BibleBook[]>(`${this.base}/api/bible/books?translation=kjv`)
    .pipe(shareReplay(1));

  // USFM id -> book name ("ROM" -> "Romans").
  readonly bookNames$: Observable<Record<string, string>> = this.bibleBooks$.pipe(
    map((books) => Object.fromEntries(books.map((b) => [b.id, b.name]))),
  );

  listNotes(query: NoteQuery = {}): Observable<Note[]> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return this.http.get<Note[]>(`${this.base}/api/notes`, { params });
  }

  createNote(input: NoteInput): Observable<Note> {
    return this.http.post<Note>(`${this.base}/api/notes`, toNoteBody(input));
  }

  // Sends every field, so kind, attribution and boards are replaced as given.
  updateNote(id: number, input: NoteInput): Observable<void> {
    return this.http.put<void>(`${this.base}/api/notes/${id}`, toNoteBody(input));
  }

  deleteNote(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/api/notes/${id}`);
  }

  listBoards(query: BoardQuery = {}): Observable<Board[]> {
    let params = new HttpParams();
    if (query.workspace) params = params.set('workspace', query.workspace);
    if (query.kind) params = params.set('kind', query.kind);
    return this.http.get<Board[]>(`${this.base}/api/boards`, { params });
  }

  // The canvas for one book of the Bible; created on first visit.
  getBibleBookBoard(book: string): Observable<Board> {
    return this.http.get<Board>(`${this.base}/api/boards/bible/${encodeURIComponent(book)}`);
  }

  getBoard(id: number): Observable<Board> {
    return this.http.get<Board>(`${this.base}/api/boards/${id}`);
  }

  createBoard(input: BoardInput): Observable<Board> {
    return this.http.post<Board>(`${this.base}/api/boards`, input);
  }

  updateBoard(id: number, input: BoardInput): Observable<void> {
    return this.http.put<void>(`${this.base}/api/boards/${id}`, input);
  }

  deleteBoard(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/api/boards/${id}`);
  }

  getLayout(boardId: number): Observable<CardPosition[]> {
    return this.http.get<CardPosition[]>(`${this.base}/api/boards/${boardId}/layout`);
  }

  saveLayout(boardId: number, positions: CardPosition[]): Observable<void> {
    return this.http.put<void>(`${this.base}/api/boards/${boardId}/layout`, { positions });
  }

  // Shapes and text drawn on the canvas, bottom to top.
  getElements(boardId: number): Observable<CanvasElement[]> {
    return this.http.get<CanvasElement[]>(`${this.base}/api/boards/${boardId}/elements`);
  }

  saveElements(boardId: number, upserts: CanvasElement[], deletes: string[]): Observable<void> {
    return this.http.put<void>(`${this.base}/api/boards/${boardId}/elements`, { upserts, deletes });
  }
}

function toNoteBody(input: NoteInput) {
  return {
    ...(input.workspace ? { workspace: input.workspace } : {}),
    content: input.content.trim(),
    kind: input.kind,
    // "" clears an existing attribution on update; reflections never keep one.
    attribution: input.kind === 'quote' ? input.attribution.trim() : '',
    boardIds: input.boardIds,
    ...(input.reference ?? {}),
    ...(input.librarySource
      ? {
          libraryBookId: input.librarySource.libraryBookId,
          location: input.librarySource.location.trim(),
        }
      : {}),
  };
}

// Boards a note from `workspace` may be put on: that workspace's own boards
// and every shared board. Book canvases fill themselves.
export function boardsForNote(boards: Board[], workspace: NoteWorkspace): Board[] {
  return boards.filter(
    (b) => b.kind === 'board' && (b.workspace === 'shared' || b.workspace === workspace),
  );
}

// Where a board lives in the app, so the sidebar shows the right section.
export function boardPath(board: Pick<Board, 'id' | 'workspace'>): string[] {
  switch (board.workspace) {
    case 'bible':
      return ['/bible/boards', String(board.id)];
    case 'library':
      return ['/library/boards', String(board.id)];
    default:
      return ['/boards', String(board.id)];
  }
}

export const WORKSPACE_LABEL: Record<NoteWorkspace, string> = {
  bible: 'Bible',
  library: 'Library',
  shared: 'Shared',
};

// The API answers 400/409 with a plain-text reason; show it when there is one.
export function errorMessage(err: unknown, fallback: string): string {
  const e = err as { error?: unknown; status?: number };
  if (typeof e?.error === 'string' && e.error.length > 0 && e.error.length < 200) {
    return e.error;
  }
  return fallback;
}

export function formatReference(
  note: Pick<Note, 'book' | 'chapter' | 'startVerse' | 'endVerse'>,
  bookNames: Record<string, string> = {},
): string | null {
  if (!note.book || note.chapter === null) return null;
  const name = bookNames[note.book] ?? note.book;
  const verses =
    note.startVerse === note.endVerse
      ? `${note.startVerse}`
      : `${note.startVerse}–${note.endVerse}`;
  return `${name} ${note.chapter}:${verses}`;
}

// "Mere Christianity · p. 42" for a note on a library book.
export function formatLibrarySource(
  note: Pick<Note, 'libraryBookTitle' | 'location'>,
): string | null {
  if (!note.libraryBookTitle) return null;
  return note.location ? `${note.libraryBookTitle} · ${note.location}` : note.libraryBookTitle;
}
