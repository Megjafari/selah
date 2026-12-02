import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { combineLatest } from 'rxjs';
import { Board, NotesApi, boardPath } from '../notes/notes-api';
import { Boards } from '../boards/boards';
import { LibraryApi, LibraryBook } from './library-api';
import { BookCover } from './book-cover';
import { NotesSwitch } from './notes-switch';
import { EmptyState } from '../layout/empty-state';

type Tab = 'books' | 'boards';

// Library > Notes > Book canvases (one per book) or Boards (the user's
// Library boards that mix books); which one comes from the route.
@Component({
  selector: 'app-library-boards',
  imports: [RouterLink, Boards, BookCover, NotesSwitch, EmptyState],
  templateUrl: './library-boards.html',
})
export class LibraryBoards implements OnInit {
  private notesApi = inject(NotesApi);
  private api = inject(LibraryApi);

  readonly boardPath = boardPath;
  readonly tab = signal<Tab>(
    inject(ActivatedRoute).snapshot.data['tab'] === 'boards' ? 'boards' : 'books',
  ).asReadonly();
  bookBoards = signal<Board[]>([]);
  books = signal<LibraryBook[]>([]);
  loading = signal(true);
  error = signal('');

  // Canvases that have notes, with their book for the cover; most notes first.
  items = computed(() => {
    const books = new Map(this.books().map((b) => [b.id, b]));
    return this.bookBoards()
      .filter((board) => board.noteCount > 0 && board.libraryBookId)
      .map((board) => ({ board, book: books.get(board.libraryBookId!) ?? null }))
      .sort(
        (a, b) => b.board.noteCount - a.board.noteCount || a.board.name.localeCompare(b.board.name),
      );
  });

  ngOnInit() {
    combineLatest({
      boards: this.notesApi.listBoards({ workspace: 'library', kind: 'book' }),
      books: this.api.listBooks(),
    }).subscribe({
      next: ({ boards, books }) => {
        this.bookBoards.set(boards);
        this.books.set(books);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load your book canvases.');
        this.loading.set(false);
      },
    });
  }
}
