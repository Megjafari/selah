import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, concat, of, shareReplay, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { Board } from '../notes/notes-api';

export type ReadingStatus = 'wantToRead' | 'reading' | 'finished';

// From Google Books (googleBooksId and coverUrl set), or from Open Library
// when Google Books is not set up (key is the work id, coverId set).
export interface BookSearchResult {
  key: string;
  title: string;
  authors: string[];
  firstPublishYear: number | null;
  coverId: number | null;
  pageCount: number | null;
  googleBooksId?: string | null;
  coverUrl?: string | null;
  publisher?: string | null;
  description?: string | null;
  categories?: string[] | null;
}

export interface DiscoverCategory {
  id: string;
  label: string;
  group: string;
}

// Browse: one category, filtered. Publisher narrows the search; years
// filter what comes back.
export interface BrowseFilters {
  category: string;
  publisher?: string;
  from?: number;
  to?: number;
  sort?: 'newest';
}

export interface BrowsePage {
  books: BookSearchResult[];
  hasMore: boolean;
}

export interface DiscoverCategories {
  all: DiscoverCategory[];
  chosen: string[];
}

export interface LibraryBook {
  id: number;
  openLibraryKey: string | null;
  googleBooksId: string | null;
  title: string;
  authors: string | null;
  coverId: number | null;
  coverUrl: string | null;
  publisher: string | null;
  description: string | null;
  categories: string | null;
  firstPublishYear: number | null;
  pageCount: number | null;
  status: ReadingStatus;
  rating: number | null;
  noteCount: number;
  createdAt: string;
  updatedAt: string | null;
  finishedAt: string | null;
  // Where the user put the book on its shelf (0 = first), or null.
  shelfPosition?: number | null;
}

export interface NewLibraryBook {
  title: string;
  authors?: string | null;
  openLibraryKey?: string | null;
  googleBooksId?: string | null;
  coverId?: number | null;
  coverUrl?: string | null;
  publisher?: string | null;
  description?: string | null;
  categories?: string | null;
  firstPublishYear?: number | null;
  pageCount?: number | null;
  status?: ReadingStatus;
}

export interface LibraryBookUpdate {
  title: string;
  authors: string | null;
  status: ReadingStatus;
  rating: number | null;
}

// About an author, from Wikipedia (credit SourceUrl under the text).
export interface AuthorInfo {
  name: string;
  description: string | null;
  bio: string;
  photoUrl: string | null;
  sourceUrl: string;
  // A few paragraphs from the article's introduction, behind Read more.
  biography?: string | null;
}

// "C. S. Lewis, Walter Hooper" -> the first two names.
export function authorNames(authors: string | null): string[] {
  const names = (authors ?? '')
    .split(/,|;| & | and /)
    .map((n) => n.trim())
    .filter((n) => n.length > 1);
  return [...new Set(names)].slice(0, 2);
}

export const STATUS_LABEL: Record<ReadingStatus, string> = {
  wantToRead: 'Want to read',
  reading: 'Reading',
  finished: 'Finished',
};

export const STATUSES: ReadingStatus[] = ['reading', 'wantToRead', 'finished'];

// Open Library serves covers by id; S, M and L sizes.
export function coverUrl(coverId: number | null, size: 'S' | 'M' | 'L' = 'M'): string | null {
  return coverId ? `https://covers.openlibrary.org/b/id/${coverId}-${size}.jpg` : null;
}

export function fromSearchResult(result: BookSearchResult, status?: ReadingStatus): NewLibraryBook {
  const google = !!result.googleBooksId;
  return {
    title: result.title,
    authors: result.authors.join(', ') || null,
    openLibraryKey: google ? null : result.key,
    googleBooksId: result.googleBooksId ?? null,
    coverId: result.coverId,
    coverUrl: result.coverUrl ?? null,
    publisher: result.publisher ?? null,
    description: result.description ?? null,
    categories: result.categories?.join(', ') || null,
    firstPublishYear: result.firstPublishYear,
    pageCount: result.pageCount,
    status,
  };
}

// The id a search result is matched to the user's books by.
export function resultKey(result: BookSearchResult): string {
  return result.googleBooksId ?? result.key;
}

export function bookKeys(book: LibraryBook): string[] {
  return [book.googleBooksId, book.openLibraryKey].filter((k): k is string => !!k);
}

export function toUpdate(
  book: LibraryBook,
  changes: Partial<LibraryBookUpdate>,
): LibraryBookUpdate {
  return {
    title: book.title,
    authors: book.authors,
    status: book.status,
    rating: book.rating,
    ...changes,
  };
}

// The books after the ones on `status` are put in the order of `bookIds`;
// books on that shelf left out go back to the default place.
export function placeOnShelf(
  books: LibraryBook[],
  status: ReadingStatus,
  bookIds: number[],
): LibraryBook[] {
  const at = new Map(bookIds.map((id, i) => [id, i]));
  return books.map((b) =>
    b.status === status ? { ...b, shelfPosition: at.get(b.id) ?? null } : b,
  );
}

// The user's books are kept in localStorage so library pages open instantly;
// every read still asks the server and replaces the copy. Cleared on login
// and logout (see auth.ts).
export const BOOKS_CACHE_KEY = 'selah.libraryBooks';
const SEARCH_CACHE_SIZE = 50;

function readCachedBooks(): LibraryBook[] | null {
  try {
    const raw = localStorage.getItem(BOOKS_CACHE_KEY);
    const books = raw ? JSON.parse(raw) : null;
    return Array.isArray(books) ? books : null;
  } catch {
    return null;
  }
}

function writeCachedBooks(books: LibraryBook[]) {
  try {
    localStorage.setItem(BOOKS_CACHE_KEY, JSON.stringify(books));
  } catch {
    // The cache is a speed-up only.
  }
}

@Injectable({ providedIn: 'root' })
export class LibraryApi {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/api/library`;

  // Recent searches, so going back to one is instant.
  private searches = new Map<string, BookSearchResult[]>();

  search(q: string): Observable<BookSearchResult[]> {
    const key = q.trim().toLowerCase();
    const cached = this.searches.get(key);
    if (cached) return of(cached);

    return this.http
      .get<BookSearchResult[]>(`${this.base}/search`, { params: new HttpParams().set('q', q) })
      .pipe(
        tap((results) => {
          this.searches.delete(key);
          this.searches.set(key, results);
          if (this.searches.size > SEARCH_CACHE_SIZE) {
            this.searches.delete(this.searches.keys().next().value!);
          }
        }),
      );
  }

  // Emits the cached books first (when there are any), then the server's.
  listBooks(status?: ReadingStatus): Observable<LibraryBook[]> {
    if (status) {
      return this.http.get<LibraryBook[]>(`${this.base}/books`, {
        params: new HttpParams().set('status', status),
      });
    }

    const fresh = this.http
      .get<LibraryBook[]>(`${this.base}/books`)
      .pipe(tap((books) => writeCachedBooks(books)));
    const cached = readCachedBooks();
    return cached ? concat(of(cached), fresh) : fresh;
  }

  // Emits the cached copy first (when there is one), then the server's.
  getBook(id: number): Observable<LibraryBook> {
    const fresh = this.http
      .get<LibraryBook>(`${this.base}/books/${id}`)
      .pipe(tap((book) => this.patchCache(id, () => book)));
    const cached = readCachedBooks()?.find((b) => b.id === id);
    return cached ? concat(of(cached), fresh) : fresh;
  }

  addBook(book: NewLibraryBook): Observable<LibraryBook> {
    return this.http.post<LibraryBook>(`${this.base}/books`, book).pipe(
      tap((created) => {
        const books = readCachedBooks();
        if (books) writeCachedBooks([created, ...books.filter((b) => b.id !== created.id)]);
      }),
    );
  }

  updateBook(id: number, update: LibraryBookUpdate): Observable<void> {
    return this.http.put<void>(`${this.base}/books/${id}`, update).pipe(
      tap(() =>
        this.patchCache(id, (b) => ({
          ...b,
          ...update,
          // On another shelf it takes the default place.
          shelfPosition: update.status !== b.status ? null : b.shelfPosition,
        })),
      ),
    );
  }

  // The order of the books on one shelf of the overview, first to last.
  reorderShelf(status: ReadingStatus, bookIds: number[]): Observable<void> {
    return this.http.put<void>(`${this.base}/shelves/order`, { status, bookIds }).pipe(
      tap(() => {
        const cached = readCachedBooks();
        if (cached) writeCachedBooks(placeOnShelf(cached, status, bookIds));
      }),
    );
  }

  // A small copy of the cover, to read its colours (for the bookshelf).
  coverThumbnail(id: number): Observable<Blob> {
    return this.http.get(`${this.base}/books/${id}/cover-thumbnail`, { responseType: 'blob' });
  }

  deleteBook(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/books/${id}`).pipe(
      tap(() => {
        const books = readCachedBooks();
        if (books) writeCachedBooks(books.filter((b) => b.id !== id));
      }),
    );
  }

  private patchCache(id: number, change: (book: LibraryBook) => LibraryBook) {
    const books = readCachedBooks();
    if (books?.some((b) => b.id === id)) {
      writeCachedBooks(books.map((b) => (b.id === id ? change(b) : b)));
    }
  }

  // Fills in the description for a book saved without one.
  // Null when Wikipedia has nothing on a writer by that name, or is down;
  // asked once per name while the app is open.
  private authorCache = new Map<string, Observable<AuthorInfo | null>>();

  author(name: string): Observable<AuthorInfo | null> {
    const key = name.toLowerCase();
    let found = this.authorCache.get(key);
    if (!found) {
      found = this.http
        .get<AuthorInfo>(`${this.base}/authors`, { params: new HttpParams().set('name', name) })
        .pipe(
          catchError(() => of(null)),
          shareReplay(1),
        );
      this.authorCache.set(key, found);
    }
    return found;
  }

  loadDetails(id: number): Observable<LibraryBook> {
    return this.http
      .post<LibraryBook>(`${this.base}/books/${id}/details`, {})
      .pipe(tap((book) => this.patchCache(id, () => book)));
  }

  discoverCategories(): Observable<DiscoverCategories> {
    return this.http.get<DiscoverCategories>(`${this.base}/discover/categories`);
  }

  setDiscoverCategories(ids: string[]): Observable<DiscoverCategories> {
    return this.http.put<DiscoverCategories>(`${this.base}/discover/categories`, { ids });
  }

  // Books like this one, without the ones already in the library.
  similar(id: number): Observable<BookSearchResult[]> {
    return this.http.get<BookSearchResult[]>(`${this.base}/books/${id}/similar`);
  }

  discover(categoryId: string): Observable<BookSearchResult[]> {
    return this.http.get<BookSearchResult[]>(
      `${this.base}/discover/${encodeURIComponent(categoryId)}`,
    );
  }

  discoverAll(filters: BrowseFilters, page: number): Observable<BrowsePage> {
    let params = new HttpParams().set('page', page);
    if (filters.publisher) params = params.set('publisher', filters.publisher);
    if (filters.from) params = params.set('from', filters.from);
    if (filters.to) params = params.set('to', filters.to);
    if (filters.sort) params = params.set('sort', filters.sort);
    return this.http.get<BrowsePage>(
      `${this.base}/discover/${encodeURIComponent(filters.category)}/all`,
      { params },
    );
  }

  // The book's canvas; created on first visit.
  getBookBoard(id: number): Observable<Board> {
    return this.http.get<Board>(`${this.base}/books/${id}/board`);
  }
}
