import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { Board, Note, NotesApi, boardPath, errorMessage } from '../notes/notes-api';
import { NoteCard } from '../notes/note-card';
import { NoteEditor } from '../notes/note-editor';
import { BoardCanvas } from './board-canvas';
import { Layout } from '../layout/layout';
import { Chevron } from '../layout/chevron';
import { Confirm } from '../layout/confirm';

export type BoardView = 'list' | 'canvas';
const VIEW_KEY = 'boardView';

function readSavedView(): BoardView {
  try {
    return localStorage.getItem(VIEW_KEY) === 'canvas' ? 'canvas' : 'list';
  } catch {
    return 'list';
  }
}

@Component({
  selector: 'app-board-detail',
  imports: [NoteCard, NoteEditor, RouterLink, BoardCanvas, NgTemplateOutlet, Chevron],
  templateUrl: './board-detail.html',
  host: {
    // In canvas mode the page fills the screen and the canvas takes the rest.
    '[class]': "isCanvas() ? 'flex flex-col flex-1 min-h-0' : 'block'",
  },
})
export class BoardDetail implements OnInit, OnDestroy {
  private confirm = inject(Confirm);
  private api = inject(NotesApi);
  private layout = inject(Layout);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  boardId = signal(0);
  board = signal<Board | null>(null);
  notes = signal<Note[]>([]);
  notFound = signal(false);
  error = signal('');

  editingBoard = signal(false);
  name = signal('');
  description = signal('');

  creating = signal(false);
  viewMode = signal<BoardView>(readSavedView());
  isCanvas = computed(() => this.viewMode() === 'canvas' && !this.notFound());
  isBook = computed(() => this.board()?.kind === 'book');
  isLibraryBook = computed(() => !!this.board()?.libraryBookId);

  // A book canvas is titled by the book's name ("Romans").
  displayName = computed(() => {
    const board = this.board();
    if (!board) return '';
    // A library book's canvas carries the book's title.
    return board.kind === 'book' && board.book
      ? ((this.bookNames() as Record<string, string>)[board.book] ?? board.book)
      : board.name;
  });

  backLink = computed(() => {
    switch (this.board()?.workspace) {
      case 'bible':
        return { path: '/bible/boards', label: 'Bible boards' };
      case 'library':
        return this.isLibraryBook()
          ? { path: '/library/notes/canvases', label: 'Book canvases' }
          : { path: '/library/notes/boards', label: 'Boards' };
      default:
        return { path: '/boards', label: 'Shared Canvas' };
    }
  });

  constructor() {
    effect(() => this.layout.fullBleed.set(this.isCanvas()));
  }

  ngOnDestroy() {
    this.layout.fullBleed.set(false);
  }
  editingNoteId = signal<number | null>(null);

  bookNames = toSignal(this.api.bookNames$.pipe(catchError(() => of({}))), {
    initialValue: {} as Record<string, string>,
  });

  ngOnInit() {
    this.route.params.subscribe((params) => {
      this.boardId.set(Number(params['id']));
      this.editingBoard.set(false);
      this.creating.set(false);
      this.editingNoteId.set(null);
      this.load();
    });
  }

  load() {
    const id = this.boardId();
    this.api.getBoard(id).subscribe({
      next: (board) => {
        this.board.set(board);
        this.notFound.set(false);
        // e.g. /boards/11 for a Bible board becomes /bible/boards/11.
        const path = boardPath(board).join('/');
        if (this.router.url.split('?')[0] !== path) {
          this.router.navigate(boardPath(board), { replaceUrl: true });
        }
      },
      error: () => this.notFound.set(true),
    });
    this.api.listNotes({ boardId: id }).subscribe((notes) => this.notes.set(notes));
  }

  setView(view: BoardView) {
    this.viewMode.set(view);
    try {
      localStorage.setItem(VIEW_KEY, view);
    } catch {
      // Remembering the view is a convenience only.
    }
  }

  startEdit() {
    const board = this.board();
    if (!board) return;
    this.name.set(board.name);
    this.description.set(board.description ?? '');
    this.error.set('');
    this.editingBoard.set(true);
  }

  saveBoard() {
    const name = this.name().trim();
    if (!name) return;

    this.api.updateBoard(this.boardId(), { name, description: this.description() }).subscribe({
      next: () => {
        this.editingBoard.set(false);
        this.load();
      },
      error: (err) => this.error.set(errorMessage(err, 'Could not save the board.')),
    });
  }

  async deleteBoard() {
    const board = this.board();
    if (!board) return;
    const ok = await this.confirm.ask({
      title: `Delete the board "${board.name}"?`,
      message: 'Its notes are kept.',
      confirmLabel: 'Delete board',
      danger: true,
    });
    if (!ok) return;

    this.api.deleteBoard(board.id).subscribe({
      next: () => this.router.navigate([this.backLink().path]),
      error: () => this.error.set('Could not delete the board.'),
    });
  }

  onNoteSaved() {
    this.creating.set(false);
    this.editingNoteId.set(null);
    this.load();
  }

  async deleteNote(note: Note) {
    if (
      !(await this.confirm.ask({
        title: 'Delete this note?',
        message: 'It is deleted everywhere it appears. This cannot be undone.',
        confirmLabel: 'Delete',
        danger: true,
      }))
    )
      return;

    this.api.deleteNote(note.id).subscribe(() => this.load());
  }
}
