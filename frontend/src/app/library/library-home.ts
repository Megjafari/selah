import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, combineLatest, of } from 'rxjs';
import { Note, NotesApi } from '../notes/notes-api';
import { NoteCard } from '../notes/note-card';
import { LibraryApi, LibraryBook } from './library-api';
import { BookCover } from './book-cover';
import { Shelf } from './shelf';
import { StarRating } from './star-rating';
import { Chevron } from '../layout/chevron';

// Library > Overview: what you are reading now, and your latest thoughts.
@Component({
  selector: 'app-library-home',
  imports: [RouterLink, NoteCard, BookCover, Shelf, StarRating, Chevron],
  templateUrl: './library-home.html',
  styleUrl: './library-home.css',
})
export class LibraryHome implements OnInit {
  private api = inject(LibraryApi);
  private notesApi = inject(NotesApi);

  books = signal<LibraryBook[]>([]);
  notes = signal<Note[]>([]);
  loading = signal(true);
  error = signal('');

  reading = computed(() => this.books().filter((b) => b.status === 'reading'));
  // Every book, in rows that move sideways: nothing is cut off.
  upNext = computed(() => this.books().filter((b) => b.status === 'wantToRead'));
  finished = computed(() =>
    this.books()
      .filter((b) => b.status === 'finished')
      .sort((a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? '')),
  );
  finishedThisYear = computed(() => {
    const year = new Date().getFullYear();
    return this.books().filter((b) => b.finishedAt && new Date(b.finishedAt).getFullYear() === year)
      .length;
  });
  recentNotes = computed(() => this.notes().slice(0, 5));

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
