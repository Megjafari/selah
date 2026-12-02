import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { of, catchError } from 'rxjs';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NotesSwitch } from '../library/notes-switch';
import { EmptyState } from '../layout/empty-state';
import { Board, Note, NoteKind, NoteQuery, NotesApi, boardsForNote } from './notes-api';
import { LibraryApi, LibraryBook } from '../library/library-api';
import { NoteCard } from './note-card';
import { NoteEditor } from './note-editor';

@Component({
  selector: 'app-notes',
  imports: [NoteCard, NoteEditor, RouterLink, NotesSwitch, EmptyState],
  templateUrl: './notes.html',
  styleUrl: './notes.css',
})
export class Notes implements OnInit, OnDestroy {
  private api = inject(NotesApi);
  private library = inject(LibraryApi);
  private route = inject(ActivatedRoute);

  // Bible > Notes or Library > Notes, from the route.
  readonly workspace: 'bible' | 'library' =
    this.route.snapshot.data['workspace'] === 'library' ? 'library' : 'bible';

  notes = signal<Note[]>([]);
  boards = signal<Board[]>([]);
  loading = signal(true);
  error = signal('');

  search = signal('');
  kind = signal<NoteKind | ''>('');
  boardId = signal<number | null>(null);
  libraryBookId = signal<number | null>(null);
  libraryBooks = signal<LibraryBook[]>([]);

  creating = signal(false);
  editingId = signal<number | null>(null);

  bookNames = toSignal(this.api.bookNames$.pipe(catchError(() => of({}))), {
    initialValue: {} as Record<string, string>,
  });

  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  ngOnInit() {
    this.load();
    this.loadBoards();
    if (this.workspace === 'library') {
      this.library.listBooks().subscribe({
        next: (books) =>
          this.libraryBooks.set([...books].sort((a, b) => a.title.localeCompare(b.title))),
        error: () => this.libraryBooks.set([]),
      });
    }
  }

  // This workspace's notes, filtered by its own or shared boards.
  private loadBoards() {
    this.api
      .listBoards({ kind: 'board' })
      .subscribe((boards) => this.boards.set(boardsForNote(boards, this.workspace)));
  }

  ngOnDestroy() {
    clearTimeout(this.searchTimer);
  }

  hasFilters(): boolean {
    return (
      this.search().trim() !== '' ||
      this.kind() !== '' ||
      this.boardId() !== null ||
      this.libraryBookId() !== null
    );
  }

  load() {
    const query: NoteQuery = {
      workspace: this.workspace,
      libraryBookId: this.libraryBookId() ?? undefined,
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

  setLibraryBook(value: string) {
    this.libraryBookId.set(value ? Number(value) : null);
    this.load();
  }

  clearFilters() {
    this.libraryBookId.set(null);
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
