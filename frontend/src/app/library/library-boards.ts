import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { combineLatest } from 'rxjs';
import { Board, NotesApi, boardPath } from '../notes/notes-api';
import { Boards } from '../boards/boards';
import { LibraryApi, LibraryBook } from './library-api';
import { BookCover } from './book-cover';

type Tab = 'books' | 'boards';
const TAB_KEY = 'libraryBoardsTab';

function readTab(): Tab {
  try {
    return localStorage.getItem(TAB_KEY) === 'boards' ? 'boards' : 'books';
  } catch {
    return 'books';
  }
}

// Library > Notes > Canvases: a canvas per book, and the user's Library
// boards that mix books.
@Component({
  selector: 'app-library-boards',
  imports: [RouterLink, Boards, BookCover],
  templateUrl: './library-boards.html',
})
export class LibraryBoards implements OnInit {
  private notesApi = inject(NotesApi);
  private api = inject(LibraryApi);

  readonly boardPath = boardPath;
  tab = signal<Tab>(readTab());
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

  setTab(tab: Tab) {
    this.tab.set(tab);
    try {
      localStorage.setItem(TAB_KEY, tab);
    } catch {
      // Remembering the tab is a convenience only.
    }
  }
}
