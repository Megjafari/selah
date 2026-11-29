import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { of, catchError } from 'rxjs';
import { Board, Note, NoteKind, NoteQuery, NotesApi, boardsForNote } from './notes-api';
import { NoteCard } from './note-card';
import { NoteEditor } from './note-editor';

@Component({
  selector: 'app-notes',
  imports: [NoteCard, NoteEditor],
  templateUrl: './notes.html',
  styleUrl: './notes.css',
})
export class Notes implements OnInit, OnDestroy {
  private api = inject(NotesApi);

  notes = signal<Note[]>([]);
  boards = signal<Board[]>([]);
  loading = signal(true);
  error = signal('');

  search = signal('');
  kind = signal<NoteKind | ''>('');
  boardId = signal<number | null>(null);

  creating = signal(false);
  editingId = signal<number | null>(null);

  bookNames = toSignal(this.api.bookNames$.pipe(catchError(() => of({}))), {
    initialValue: {} as Record<string, string>,
  });

  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  ngOnInit() {
    this.load();
    this.loadBoards();
  }

  // The Bible notes page: Bible notes, filtered by Bible or shared boards.
  private loadBoards() {
    this.api
      .listBoards({ kind: 'board' })
      .subscribe((boards) => this.boards.set(boardsForNote(boards, 'bible')));
  }

  ngOnDestroy() {
    clearTimeout(this.searchTimer);
  }

  hasFilters(): boolean {
    return this.search().trim() !== '' || this.kind() !== '' || this.boardId() !== null;
  }

  load() {
    const query: NoteQuery = {
      workspace: 'bible',
      q: this.search().trim() || undefined,
      kind: this.kind() || undefined,
      boardId: this.boardId() ?? undefined,
    };

    this.loading.set(true);
    this.error.set('');
    this.api.listNotes(query).subscribe({
      next: (notes) => {
        this.notes.set(notes);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load notes.');
        this.loading.set(false);
      },
    });
  }

  onSearch(value: string) {
    this.search.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.load(), 300);
  }

  setKind(value: string) {
    this.kind.set(value as NoteKind | '');
    this.load();
  }

  setBoard(value: string) {
    this.boardId.set(value ? Number(value) : null);
    this.load();
  }

  clearFilters() {
    this.search.set('');
    this.kind.set('');
    this.boardId.set(null);
    this.load();
  }

  onSaved() {
    this.creating.set(false);
    this.editingId.set(null);
    this.load();
    this.loadBoards();
  }

  deleteNote(note: Note) {
    if (!confirm('Delete this note? This cannot be undone.')) return;

    this.api.deleteNote(note.id).subscribe({
      next: () => this.notes.update((notes) => notes.filter((n) => n.id !== note.id)),
      error: () => this.error.set('Could not delete the note.'),
    });
  }
}
