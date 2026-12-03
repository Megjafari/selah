import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, combineLatest, of } from 'rxjs';
import { Note, NotesApi } from '../notes/notes-api';
import { NoteCard } from '../notes/note-card';
import { LibraryApi, LibraryBook, placeOnShelf } from './library-api';
import { Bookshelf, ShelfMove, ShelfOrder } from './bookshelf';

// Library > My bookshelf: your books on a bookshelf, and your latest thoughts.
@Component({
  selector: 'app-library-home',
  imports: [RouterLink, NoteCard, Bookshelf],
  templateUrl: './library-home.html',
})
export class LibraryHome implements OnInit {
  private api = inject(LibraryApi);
  private notesApi = inject(NotesApi);

  books = signal<LibraryBook[]>([]);
  notes = signal<Note[]>([]);
  loading = signal(true);
  error = signal('');
  moveError = signal('');

  finishedThisYear = computed(() => {
    const year = new Date().getFullYear();
    return this.books().filter((b) => b.finishedAt && new Date(b.finishedAt).getFullYear() === year)
      .length;
  });
  // On the plaque on top of the bookcase.
  summary = computed(() => {
    const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
    return [
      count(this.books().length, 'book', 'books'),
      `${this.finishedThisYear()} finished this year`,
      count(this.notes().length, 'note', 'notes'),
    ].join(' · ');
  });
  recentNotes = computed(() => this.notes().slice(0, 5));

  // A book dragged to another shelf: moved at once, put back if saving fails.
  move({ book, status }: ShelfMove) {
    const before = this.books();
    const finishedAt = status === 'finished' ? new Date().toISOString() : null;
    // On another shelf it takes the default place, first.
    this.books.set(
      before.map((b) => (b.id === book.id ? { ...b, status, finishedAt, shelfPosition: null } : b)),
    );
    this.moveError.set('');
    this.api
      .updateBook(book.id, {
        title: book.title,
        authors: book.authors,
        status,
        rating: book.rating,
      })
      .subscribe({
        error: () => {
          this.books.set(before);
          this.moveError.set(`Could not move "${book.title}". Try again.`);
        },
      });
  }

  reorder({ status, bookIds }: ShelfOrder) {
    const before = this.books();
    this.books.set(placeOnShelf(before, status, bookIds));
    this.moveError.set('');
    this.api.reorderShelf(status, bookIds).subscribe({
      error: () => {
        this.books.set(before);
        this.moveError.set('Could not save the order of the shelf. Try again.');
      },
    });
  }

  ngOnInit() {
    combineLatest({
      books: this.api.listBooks(),
      notes: this.notesApi.listNotes({ workspace: 'library' }).pipe(catchError(() => of([]))),
    }).subscribe({
      next: ({ books, notes }) => {
        this.books.set(books);
        this.notes.set(notes);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load your library.');
        this.loading.set(false);
      },
    });
  }
}
