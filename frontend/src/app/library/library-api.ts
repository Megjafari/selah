import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Board } from '../notes/notes-api';

export type ReadingStatus = 'wantToRead' | 'reading' | 'finished';

export interface BookSearchResult {
  key: string;
  title: string;
  authors: string[];
  firstPublishYear: number | null;
  coverId: number | null;
  pageCount: number | null;
}

export interface LibraryBook {
  id: number;
  openLibraryKey: string | null;
  title: string;
  authors: string | null;
  coverId: number | null;
  firstPublishYear: number | null;
  pageCount: number | null;
  status: ReadingStatus;
  rating: number | null;
  noteCount: number;
  createdAt: string;
  updatedAt: string | null;
  finishedAt: string | null;
}

export interface NewLibraryBook {
  title: string;
  authors?: string | null;
  openLibraryKey?: string | null;
  coverId?: number | null;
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

export function fromSearchResult(result: BookSearchResult): NewLibraryBook {
  return {
    title: result.title,
    authors: result.authors.join(', ') || null,
    openLibraryKey: result.key,
    coverId: result.coverId,
    firstPublishYear: result.firstPublishYear,
    pageCount: result.pageCount,
  };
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

@Injectable({ providedIn: 'root' })
export class LibraryApi {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/api/library`;

  search(q: string): Observable<BookSearchResult[]> {
    return this.http.get<BookSearchResult[]>(`${this.base}/search`, {
      params: new HttpParams().set('q', q),
    });
  }

  listBooks(status?: ReadingStatus): Observable<LibraryBook[]> {
    const params = status ? new HttpParams().set('status', status) : undefined;
    return this.http.get<LibraryBook[]>(`${this.base}/books`, { params });
  }

  getBook(id: number): Observable<LibraryBook> {
    return this.http.get<LibraryBook>(`${this.base}/books/${id}`);
  }

  addBook(book: NewLibraryBook): Observable<LibraryBook> {
    return this.http.post<LibraryBook>(`${this.base}/books`, book);
  }

  updateBook(id: number, update: LibraryBookUpdate): Observable<void> {
    return this.http.put<void>(`${this.base}/books/${id}`, update);
  }

  deleteBook(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/books/${id}`);
  }

  // The book's canvas; created on first visit.
  getBookBoard(id: number): Observable<Board> {
    return this.http.get<Board>(`${this.base}/books/${id}/board`);
  }
}
