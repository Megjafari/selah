import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map, shareReplay } from 'rxjs';
import { environment } from '../../environments/environment';

export type NoteKind = 'reflection' | 'quote';

export interface NoteBoard {
  id: number;
  name: string;
}

export interface Note {
  id: number;
  kind: NoteKind;
  content: string;
  attribution: string | null;
  book: string | null;
  chapter: number | null;
  startVerse: number | null;
  endVerse: number | null;
  createdAt: string;
  updatedAt: string | null;
  boards: NoteBoard[];
}

export interface BibleReference {
  book: string;
  chapter: number;
  startVerse: number;
  endVerse: number;
}

export interface NoteInput {
  content: string;
  kind: NoteKind;
  attribution: string;
  boardIds: number[];
  reference: BibleReference | null;
}

export interface NoteQuery {
  book?: string;
  chapter?: number;
  boardId?: number;
  kind?: NoteKind;
  q?: string;
}

export interface Board {
  id: number;
  name: string;
  description: string | null;
  createdAt: string;
  noteCount: number;
}

export interface CardPosition {
  noteId: number;
  x: number;
  y: number;
}

export interface BoardInput {
  name: string;
  description: string;
}

interface BibleBook {
  id: string;
  name: string;
}

@Injectable({ providedIn: 'root' })
export class NotesApi {
  private http = inject(HttpClient);
  private base = environment.apiUrl;

  // USFM id -> book name ("ROM" -> "Romans"), loaded once.
  readonly bookNames$: Observable<Record<string, string>> = this.http
    .get<BibleBook[]>(`${this.base}/api/bible/books?translation=kjv`)
    .pipe(
      map((books) => Object.fromEntries(books.map((b) => [b.id, b.name]))),
      shareReplay(1),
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

  listBoards(): Observable<Board[]> {
    return this.http.get<Board[]>(`${this.base}/api/boards`);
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
}

function toNoteBody(input: NoteInput) {
  return {
    content: input.content.trim(),
    kind: input.kind,
    // "" clears an existing attribution on update; reflections never keep one.
    attribution: input.kind === 'quote' ? input.attribution.trim() : '',
    boardIds: input.boardIds,
    ...(input.reference ?? {}),
  };
}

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
