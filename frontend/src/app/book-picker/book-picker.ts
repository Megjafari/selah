import { Component, inject, signal, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

interface Book {
  id: string;
  name: string;
  testament: string;
}

interface ChapterProgress {
  book: string;
  chapter: number;
  readAt: string;
}

@Component({
  selector: 'app-book-picker',
  imports: [],
  templateUrl: './book-picker.html',
  styleUrl: './book-picker.css',
})
export class BookPicker implements OnInit {
  private http = inject(HttpClient);

  books = signal<Book[]>([]);
  expandedBook = signal<string | null>(null);
  chapters = signal<number[]>([]);
  readChapters = signal<Set<string>>(new Set()); // keys like "GEN-1"

  ngOnInit() {
    this.http
      .get<Book[]>(`${environment.apiUrl}/api/bible/books?translation=kjv`)
      .subscribe((data) => this.books.set(data));

    this.loadProgress();
  }

  private loadProgress() {
    this.http
      .get<ChapterProgress[]>(`${environment.apiUrl}/api/readingprogress`)
      .subscribe((data) => {
        this.readChapters.set(new Set(data.map((p) => `${p.book}-${p.chapter}`)));
      });
  }

  oldTestament(): Book[] {
    return this.books().filter((b) => b.testament === 'OT');
  }

  newTestament(): Book[] {
    return this.books().filter((b) => b.testament === 'NT');
  }

  toggleBook(book: Book) {
    if (this.expandedBook() === book.id) {
      this.expandedBook.set(null);
      this.chapters.set([]);
      return;
    }

    this.expandedBook.set(book.id);
    this.chapters.set([]);
    this.http
      .get<number[]>(`${environment.apiUrl}/api/bible/books/${book.id}/chapters?translation=kjv`)
      .subscribe((data) => this.chapters.set(data));
  }

  isRead(book: string, chapter: number): boolean {
    return this.readChapters().has(`${book}-${chapter}`);
  }

  toggleChapter(book: string, chapter: number) {
    const key = `${book}-${chapter}`;
    const isCurrentlyRead = this.readChapters().has(key);

    const endpoint = isCurrentlyRead ? 'unmark' : 'mark-already-read';
    const body = isCurrentlyRead
      ? { book, chapter }
      : { book, chapters: [chapter] };

    this.http
      .post(`${environment.apiUrl}/api/readingprogress/${endpoint}`, body)
      .subscribe(() => {
        const set = new Set(this.readChapters());
        if (isCurrentlyRead) {
          set.delete(key);
        } else {
          set.add(key);
        }
        this.readChapters.set(set);
      });
  }

  selectAll(book: string) {
    const unread = this.chapters().filter((c) => !this.isRead(book, c));
    if (unread.length === 0) return;

    this.http
      .post(`${environment.apiUrl}/api/readingprogress/mark-already-read`, { book, chapters: unread })
      .subscribe(() => {
        const set = new Set(this.readChapters());
        unread.forEach((c) => set.add(`${book}-${c}`));
        this.readChapters.set(set);
      });
  }
}