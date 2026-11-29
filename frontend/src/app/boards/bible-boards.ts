import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { BibleBook, Board, NotesApi, boardPath } from '../notes/notes-api';
import { Boards } from './boards';

type Tab = 'books' | 'boards';
const TAB_KEY = 'bibleBoardsTab';

function readTab(): Tab {
  try {
    return localStorage.getItem(TAB_KEY) === 'boards' ? 'boards' : 'books';
  } catch {
    return 'books';
  }
}

// Bible > Boards: a canvas per book of the Bible, and the user's Bible boards.
@Component({
  selector: 'app-bible-boards',
  imports: [RouterLink, Boards],
  templateUrl: './bible-boards.html',
})
export class BibleBoards implements OnInit {
  private api = inject(NotesApi);

  readonly boardPath = boardPath;
  tab = signal<Tab>(readTab());
  // Only books with notes are listed; an empty canvas is not worth a tile.
  bookBoards = signal<Board[]>([]);
  loading = signal(true);
  error = signal('');

  private books = toSignal(this.api.bibleBooks$.pipe(catchError(() => of([] as BibleBook[]))), {
    initialValue: [] as BibleBook[],
  });

  // Book canvases in Bible order (Genesis first), with the book's name.
  books$ = computed(() => {
    const order = new Map(this.books().map((b, i) => [b.id, i]));
    const names = new Map(this.books().map((b) => [b.id, b.name]));
    return this.bookBoards()
      .filter((board) => board.noteCount > 0)
      .sort((a, b) => (order.get(a.book!) ?? 999) - (order.get(b.book!) ?? 999))
      .map((board) => ({ board, name: names.get(board.book!) ?? board.book! }));
  });

  ngOnInit() {
    this.api.listBoards({ workspace: 'bible', kind: 'book' }).subscribe({
      next: (boards) => {
        this.bookBoards.set(boards);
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
