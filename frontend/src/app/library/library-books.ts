import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import {
  BookSearchResult,
  LibraryApi,
  LibraryBook,
  ReadingStatus,
  STATUSES,
  STATUS_LABEL,
  fromSearchResult,
  resultKey,
  bookKeys,
} from './library-api';
import { errorMessage } from '../notes/notes-api';
import { BookCover } from './book-cover';
import { StarRating } from './star-rating';
import { BookSheet } from './book-sheet';
import { Confirm } from '../layout/confirm';

type Filter = ReadingStatus | 'all';

// Library > Books: find books on Open Library, add them, and browse your own.
@Component({
  selector: 'app-library-books',
  imports: [RouterLink, BookCover, BookSheet, StarRating],
  templateUrl: './library-books.html',
  styleUrl: './library-books.css',
})
export class LibraryBooks implements OnInit, OnDestroy {
  private confirm = inject(Confirm);
  private api = inject(LibraryApi);
  private router = inject(Router);

  readonly STATUS_LABEL = STATUS_LABEL;
  readonly filters: Filter[] = ['all', ...STATUSES];

  books = signal<LibraryBook[]>([]);
  loading = signal(true);

  // Covers in a grid, or a compact list; remembered on this device.
  view = signal<BooksView>(readView());
  error = signal('');
  // "See all" on the overview opens Books on one status (?status=finished).
  filter = signal<Filter>(
    toFilter(inject(ActivatedRoute).snapshot.queryParamMap.get('status'), this.filters),
  );

  query = signal('');
  results = signal<BookSearchResult[]>([]);
  searching = signal(false);
  searchError = signal('');
  addingKey = signal<string | null>(null);
  removingId = signal<number | null>(null);
  // A result opened to read about it before adding.
  open = signal<BookSearchResult | null>(null);

  manual = signal(false);
  manualTitle = signal('');
  manualAuthors = signal('');

  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  private searchSub: Subscription | undefined;
  readonly skeletonRows = [1, 2, 3, 4];

  // Google Books or Open Library id -> the user's copy, to show "In your library".
  owned = computed(
    () => new Map(this.books().flatMap((b) => bookKeys(b).map((k) => [k, b] as const))),
  );

  readonly resultKey = resultKey;

  // Where the results came from, for the credit line.
  fromGoogle = computed(() => this.results().some((r) => !!r.googleBooksId));

  setView(view: BooksView) {
    this.view.set(view);
    try {
      localStorage.setItem(VIEW_KEY, view);
    } catch {
      // Remembering the view is a convenience only.
    }
  }

  shown = computed(() => {
    const filter = this.filter();
    return filter === 'all' ? this.books() : this.books().filter((b) => b.status === filter);
  });

  count(filter: Filter): number {
    return filter === 'all'
      ? this.books().length
      : this.books().filter((b) => b.status === filter).length;
  }

  filterLabel(filter: Filter): string {
    return filter === 'all' ? 'All' : STATUS_LABEL[filter];
  }

  ngOnInit() {
    this.api.listBooks().subscribe({
      next: (books) => {
        this.books.set(books);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load your books.');
        this.loading.set(false);
      },
    });
  }

  ngOnDestroy() {
    clearTimeout(this.searchTimer);
    this.searchSub?.unsubscribe();
  }

  onQuery(value: string) {
    this.query.set(value);
    clearTimeout(this.searchTimer);
    if (value.trim().length < 2) {
      this.searchSub?.unsubscribe();
      this.results.set([]);
      this.searching.set(false);
      this.searchError.set('');
      return;
    }
    this.searchTimer = setTimeout(() => this.runSearch(), 250);
  }

  runSearch() {
    const q = this.query().trim();
    if (q.length < 2) return;

    // Only the latest search matters; drop any still on its way.
    clearTimeout(this.searchTimer);
    this.searchSub?.unsubscribe();
    this.searching.set(true);
    this.searchError.set('');
    this.searchSub = this.api.search(q).subscribe({
      next: (results) => {
        this.results.set(results);
        this.searching.set(false);
      },
      error: (err) => {
        this.results.set([]);
        this.searching.set(false);
        this.searchError.set(
          err?.status === 429
            ? 'Too many searches. Wait a moment and try again.'
            : 'Book search is unavailable right now.',
        );
      },
    });
  }

  clearSearch() {
    this.onQuery('');
  }

  // Publisher, pages and category: what tells editions apart.
  facts(result: BookSearchResult): string {
    return [
      result.publisher,
      result.pageCount ? `${result.pageCount} pages` : null,
      result.categories?.[0],
    ]
      .filter(Boolean)
      .join(' · ');
  }

  authors(result: BookSearchResult): string {
    return result.authors.join(', ');
  }

  add(result: BookSearchResult) {
    this.addingKey.set(resultKey(result));
    this.searchError.set('');
    this.api.addBook(fromSearchResult(result)).subscribe({
      next: (book) => {
        this.addingKey.set(null);
        this.books.update((books) => [book, ...books]);
      },
      error: (err) => {
        this.addingKey.set(null);
        this.searchError.set(errorMessage(err, 'Could not add the book.'));
      },
    });
  }

  // Undo an Add from the results. Notes are kept, so only a book with notes asks first.
  async remove(book: LibraryBook) {
    if (
      book.noteCount > 0 &&
      !(await this.confirm.ask({
        title: `Remove "${book.title}" from your library?`,
        message: 'Its notes are kept under Library > Notes.',
        confirmLabel: 'Remove',
        danger: true,
      }))
    ) {
      return;
    }
    this.removingId.set(book.id);
    this.searchError.set('');
    this.api.deleteBook(book.id).subscribe({
      next: () => {
        this.removingId.set(null);
        this.books.update((books) => books.filter((b) => b.id !== book.id));
      },
      error: (err) => {
        this.removingId.set(null);
        this.searchError.set(errorMessage(err, 'Could not remove the book.'));
      },
    });
  }

  addManual() {
    const title = this.manualTitle().trim();
    if (!title) return;

    this.error.set('');
    this.api.addBook({ title, authors: this.manualAuthors().trim() || null }).subscribe({
      next: (book) => this.router.navigate(['/library/books', book.id]),
      error: (err) => this.error.set(errorMessage(err, 'Could not add the book.')),
    });
  }
}

type BooksView = 'grid' | 'list';
const VIEW_KEY = 'selah.booksView';

function readView(): BooksView {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid';
  } catch {
    return 'grid';
  }
}

function toFilter(value: string | null, filters: Filter[]): Filter {
  return filters.find((f) => f === value) ?? 'all';
}
