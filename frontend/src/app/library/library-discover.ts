import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  BookSearchResult,
  DiscoverCategory,
  LibraryApi,
  LibraryBook,
  bookKeys,
  resultKey,
} from './library-api';
import { BookCover } from './book-cover';
import { BookSheet } from './book-sheet';
import { Shelf } from './shelf';
import { LibraryBrowse } from './library-browse';
import { Chevron } from '../layout/chevron';

interface Row {
  category: DiscoverCategory;
  books: BookSearchResult[];
  loading: boolean;
  error: boolean;
}

// Discover: "For you", a row of books per category the user follows; or
// "Browse", every book in one category with filters (when the URL has
// ?category=…, as View all links do).
@Component({
  selector: 'app-library-discover',
  imports: [BookCover, BookSheet, RouterLink, Shelf, LibraryBrowse, Chevron],
  templateUrl: './library-discover.html',
  styleUrl: './library-discover.css',
})
export class LibraryDiscover implements OnInit {
  private api = inject(LibraryApi);
  private route = inject(ActivatedRoute);

  browsing = signal(false);
  // The rows load the first time For you is shown, not while browsing.
  private rowsWanted = false;

  categories = signal<DiscoverCategory[]>([]);
  chosen = signal<string[]>([]);
  loaded = signal(false);
  error = signal('');

  // Choosing categories: a draft until saved.
  picking = signal(false);
  draft = signal<string[]>([]);
  saving = signal(false);

  rows = signal<Row[]>([]);
  books = signal<LibraryBook[]>([]);
  open = signal<BookSearchResult | null>(null);

  readonly resultKey = resultKey;

  readonly maxCategories = 12;

  groups = computed(() => {
    const byGroup = new Map<string, DiscoverCategory[]>();
    for (const c of this.categories()) byGroup.set(c.group, [...(byGroup.get(c.group) ?? []), c]);
    return [...byGroup.entries()].map(([name, items]) => ({ name, items }));
  });

  // The user's copy of a book, by Google Books or Open Library id.
  owned = computed(
    () => new Map(this.books().flatMap((b) => bookKeys(b).map((k) => [k, b] as const))),
  );

  // Browse opens on the first category the user follows.
  browseCategory = computed(() => this.chosen()[0] ?? 'classics');

  ngOnInit() {
    this.route.queryParamMap.subscribe((params) => {
      this.browsing.set(params.has('category'));
      if (!this.browsing() && !this.rowsWanted) {
        this.rowsWanted = true;
        if (this.loaded()) this.loadRows();
      }
    });
    this.api.listBooks().subscribe((books) => this.books.set(books));
    this.api.discoverCategories().subscribe({
      next: (res) => {
        this.categories.set(res.all);
        this.chosen.set(res.chosen);
        this.loaded.set(true);
        if (res.chosen.length === 0 && !this.browsing()) this.startPicking();
        if (this.rowsWanted) this.loadRows();
      },
      error: () => this.error.set('Could not load Discover. Try again later.'),
    });
  }

  startPicking() {
    this.draft.set([...this.chosen()]);
    this.picking.set(true);
  }

  toggle(id: string) {
    this.draft.update((ids) =>
      ids.includes(id)
        ? ids.filter((x) => x !== id)
        : ids.length >= this.maxCategories
          ? ids
          : [...ids, id],
    );
  }

  saveCategories() {
    this.saving.set(true);
    this.api.setDiscoverCategories(this.draft()).subscribe({
      next: (res) => {
        this.saving.set(false);
        this.chosen.set(res.chosen);
        this.picking.set(false);
        this.loadRows();
      },
      error: () => {
        this.saving.set(false);
        this.error.set('Could not save your categories.');
      },
    });
  }

  // One row per chosen category, each loading on its own.
  private loadRows() {
    const byId = new Map(this.categories().map((c) => [c.id, c]));
    const previous = new Map(this.rows().map((r) => [r.category.id, r]));
    const rows = this.chosen()
      .map((id) => byId.get(id))
      .filter((c): c is DiscoverCategory => !!c)
      .map(
        (category) =>
          previous.get(category.id) ?? { category, books: [], loading: true, error: false },
      );
    this.rows.set(rows);

    for (const row of rows.filter((r) => r.loading)) {
      this.api.discover(row.category.id).subscribe({
        next: (books) => this.patchRow(row.category.id, { books, loading: false }),
        error: () => this.patchRow(row.category.id, { loading: false, error: true }),
      });
    }
  }

  private patchRow(id: string, change: Partial<Row>) {
    this.rows.update((rows) => rows.map((r) => (r.category.id === id ? { ...r, ...change } : r)));
  }

  show(book: BookSearchResult) {
    this.open.set(book);
  }

  onAdded(book: LibraryBook) {
    this.books.update((books) => [book, ...books]);
  }

  authors(book: BookSearchResult): string {
    return book.authors.join(', ') || 'Unknown author';
  }

  skeletons = [1, 2, 3, 4, 5, 6];
}
