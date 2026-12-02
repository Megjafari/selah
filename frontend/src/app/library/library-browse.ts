import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Location } from '@angular/common';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import {
  BookSearchResult,
  BrowseFilters,
  DiscoverCategory,
  LibraryApi,
  LibraryBook,
  bookKeys,
  resultKey,
} from './library-api';
import { BookCover } from './book-cover';
import { BookSheet } from './book-sheet';

const DEFAULT_CATEGORY = 'classics';

// Browse: every book in one category, with filters, a page at a time.
// The filters live in the URL, so "View all" links and Back work.
@Component({
  selector: 'app-library-browse',
  imports: [BookCover, BookSheet],
  templateUrl: './library-browse.html',
  styleUrl: './library-browse.css',
})
export class LibraryBrowse implements OnInit {
  private api = inject(LibraryApi);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private location = inject(Location);

  categories = signal<DiscoverCategory[]>([]);
  filters = signal<BrowseFilters>({ category: DEFAULT_CATEGORY });

  results = signal<BookSearchResult[]>([]);
  page = signal(0);
  hasMore = signal(false);
  loading = signal(false);
  // New filters are loading over the books still shown.
  replacing = signal(false);
  error = signal('');

  books = signal<LibraryBook[]>([]);
  open = signal<BookSearchResult | null>(null);

  // Publishers seen in this category, for suggestions in the filter.
  private seenPublishers = new Map<string, number>();
  publishers = signal<string[]>([]);

  private request: Subscription | undefined;
  private startCount = 0;
  // Opened through View all in Discover: show a way back there. Read once,
  // since changing a filter replaces the history entry and its state.
  readonly fromDiscover = !!(history.state as { fromDiscover?: boolean } | null)?.fromDiscover;

  readonly resultKey = resultKey;
  readonly skeletons = Array.from({ length: 12 }, (_, i) => i);
  readonly thisYear = new Date().getFullYear();

  groups = computed(() => {
    const byGroup = new Map<string, DiscoverCategory[]>();
    for (const c of this.categories()) byGroup.set(c.group, [...(byGroup.get(c.group) ?? []), c]);
    return [...byGroup.entries()].map(([name, items]) => ({ name, items }));
  });

  category = computed(() => this.categories().find((c) => c.id === this.filters().category));

  filtered = computed(() => {
    const f = this.filters();
    return !!(f.publisher || f.from || f.to || f.sort === 'newest');
  });

  owned = computed(
    () => new Map(this.books().flatMap((b) => bookKeys(b).map((k) => [k, b] as const))),
  );

  ngOnInit() {
    this.api.listBooks().subscribe((books) => this.books.set(books));
    this.api.discoverCategories().subscribe((res) => this.categories.set(res.all));
    this.route.queryParams.subscribe((params) => this.applyParams(params));
  }

  back() {
    this.location.back();
  }

  // ---- Filters (kept in the URL) ----

  setCategory(category: string) {
    this.update({ category, publisher: undefined });
  }

  setSort(sort: 'relevance' | 'newest') {
    this.update({ sort: sort === 'newest' ? 'newest' : undefined });
  }

  setPublisher(value: string) {
    this.update({ publisher: value.trim() || undefined });
  }

  setYear(which: 'from' | 'to', value: string) {
    const year = Number(value);
    this.update({ [which]: value.trim() && Number.isInteger(year) && year > 0 ? year : undefined });
  }

  clearFilters() {
    this.update({ publisher: undefined, from: undefined, to: undefined, sort: undefined });
  }

  private update(change: Partial<BrowseFilters>) {
    const next = { ...this.filters(), ...change };
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        category: next.category,
        publisher: next.publisher ?? null,
        from: next.from ?? null,
        to: next.to ?? null,
        sort: next.sort ?? null,
      },
      replaceUrl: true,
    });
  }

  private applyParams(params: Params) {
    const num = (v: unknown) => (v && Number.isInteger(Number(v)) ? Number(v) : undefined);
    const next: BrowseFilters = {
      category: params['category'] || DEFAULT_CATEGORY,
      publisher: params['publisher'] || undefined,
      from: num(params['from']),
      to: num(params['to']),
      sort: params['sort'] === 'newest' ? 'newest' : undefined,
    };
    if (next.category !== this.filters().category) {
      this.seenPublishers.clear();
      this.publishers.set([]);
    }
    this.filters.set(next);
    // The books shown stay (dimmed) until the new ones arrive.
    this.replacing.set(this.results().length > 0);
    this.load(0);
  }

  // ---- Loading, a page at a time ----

  loadMore() {
    this.load(this.page() + 1);
  }

  // Years are filtered after Google answers, so a page can come back
  // nearly empty: keep going (a few pages at most) until there is a screenful.
  private static readonly ENOUGH = 12;
  private static readonly MAX_EXTRA_PAGES = 4;

  private load(page: number, extra = 0) {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    const before = page === 0 ? 0 : this.results().length;
    this.request = this.api.discoverAll(this.filters(), page).subscribe({
      next: (res) => {
        this.page.set(page);
        this.hasMore.set(res.hasMore);
        if (page === 0) {
          // A new search: swap the books shown for these.
          this.replacing.set(false);
          this.results.set(dedupe(res.books));
        } else {
          const seen = new Set(this.results().map(resultKey));
          this.results.update((list) => [
            ...list,
            ...res.books.filter((b) => !seen.has(resultKey(b))),
          ]);
        }
        this.notePublishers(res.books);

        const gained = this.results().length - (extra === 0 ? before : this.startCount);
        if (extra === 0) this.startCount = before;
        const yearFiltered = !!(this.filters().from || this.filters().to);
        if (
          yearFiltered &&
          res.hasMore &&
          gained < LibraryBrowse.ENOUGH &&
          extra < LibraryBrowse.MAX_EXTRA_PAGES
        ) {
          this.load(page + 1, extra + 1);
          return;
        }
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        if (page === 0) {
          this.replacing.set(false);
          this.results.set([]);
        }
        this.error.set("Couldn't load these books right now.");
      },
    });
  }

  private notePublishers(books: BookSearchResult[]) {
    for (const b of books) {
      if (b.publisher)
        this.seenPublishers.set(b.publisher, (this.seenPublishers.get(b.publisher) ?? 0) + 1);
    }
    this.publishers.set(
      [...this.seenPublishers.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 40)
        .map(([name]) => name),
    );
  }

  authors(book: BookSearchResult): string {
    return book.authors.join(', ') || 'Unknown author';
  }

  onAdded(book: LibraryBook) {
    this.books.update((books) => [book, ...books]);
  }
}

function dedupe(books: BookSearchResult[]): BookSearchResult[] {
  const seen = new Set<string>();
  return books.filter((b) => !seen.has(resultKey(b)) && !!seen.add(resultKey(b)));
}
