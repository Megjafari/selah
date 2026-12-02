import { Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  BookSearchResult,
  DiscoverCategory,
  LibraryApi,
  LibraryBook,
  bookKeys,
  fromSearchResult,
  resultKey,
} from './library-api';
import { BookCover } from './book-cover';

interface Row {
  category: DiscoverCategory;
  books: BookSearchResult[];
  loading: boolean;
  error: boolean;
}

// Discover: books in the categories the user follows, one row each.
@Component({
  selector: 'app-library-discover',
  imports: [BookCover, RouterLink],
  templateUrl: './library-discover.html',
  styleUrl: './library-discover.css',
})
export class LibraryDiscover implements OnInit {
  private api = inject(LibraryApi);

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
  adding = signal(false);
  addError = signal('');

  readonly resultKey = resultKey;

  // Bumped when a row scrolls or the window resizes, so the arrows update.
  private scrolled = signal(0);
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

  ngOnInit() {
    this.api.listBooks().subscribe((books) => this.books.set(books));
    this.api.discoverCategories().subscribe({
      next: (res) => {
        this.categories.set(res.all);
        this.chosen.set(res.chosen);
        this.loaded.set(true);
        if (res.chosen.length === 0) this.startPicking();
        this.loadRows();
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
    // Once the books are on screen, show the arrows that apply.
    setTimeout(() => this.moved());
  }

  // ---- Rows move sideways with arrow buttons, a screenful at a time ----

  @HostListener('window:resize')
  moved() {
    this.scrolled.update((n) => n + 1);
  }

  // Whether there is more to see in that direction.
  canSlide(shelf: HTMLElement, direction: 1 | -1): boolean {
    this.scrolled();
    return direction < 0
      ? shelf.scrollLeft > 4
      : shelf.scrollLeft + shelf.clientWidth < shelf.scrollWidth - 4;
  }

  slide(shelf: HTMLElement, direction: 1 | -1) {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    shelf.scrollBy({
      left: direction * Math.max(shelf.clientWidth * 0.9, 200),
      behavior: reduce ? 'auto' : 'smooth',
    });
  }

  show(book: BookSearchResult) {
    this.addError.set('');
    this.open.set(book);
  }

  @HostListener('document:keydown.escape')
  close() {
    this.open.set(null);
  }

  add(book: BookSearchResult) {
    this.adding.set(true);
    this.addError.set('');
    this.api.addBook(fromSearchResult(book, 'wantToRead')).subscribe({
      next: (created) => {
        this.adding.set(false);
        this.books.update((books) => [created, ...books]);
      },
      error: () => {
        this.adding.set(false);
        this.addError.set('Could not add the book.');
      },
    });
  }

  authors(book: BookSearchResult): string {
    return book.authors.join(', ') || 'Unknown author';
  }

  skeletons = [1, 2, 3, 4, 5, 6];
}
