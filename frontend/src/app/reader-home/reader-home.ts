import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { environment } from '../../environments/environment';
import { BOOKS, BOOK_NAMES, CanonBook, SECTIONS, Testament } from '../bible/canon';

interface ChapterProgress {
  book: string;
  chapter: number;
}

interface Volume extends CanonBook {
  read: number;
  percent: number;
  finished: boolean;
  current: boolean;
}

@Component({
  selector: 'app-reader-home',
  imports: [RouterLink],
  templateUrl: './reader-home.html',
  styleUrl: './reader-home.css',
})
export class ReaderHome implements OnInit {
  private http = inject(HttpClient);

  lastRead = signal<{ book: string; chapter: number } | null>(readLastRead());
  private readByBook = signal(new Map<string, Set<number>>());

  lastReadName = computed(() => {
    const last = this.lastRead();
    return last ? `${BOOK_NAMES[last.book] ?? last.book} ${last.chapter}` : null;
  });

  private volumes = computed<Volume[]>(() =>
    BOOKS.map((book) => {
      const read = Math.min(this.readByBook().get(book.id)?.size ?? 0, book.chapters);
      return {
        ...book,
        read,
        percent: (read / book.chapters) * 100,
        finished: read >= book.chapters,
        current: this.lastRead()?.book === book.id,
      };
    }),
  );

  testaments = computed(() =>
    (['OT', 'NT'] as Testament[]).map((testament) => {
      const books = this.volumes().filter((v) => v.testament === testament);
      return {
        testament,
        name: testament === 'OT' ? 'Old Testament' : 'New Testament',
        finished: books.filter((b) => b.finished).length,
        total: books.length,
        sections: SECTIONS.filter((s) => s.testament === testament).map((s) => ({
          ...s,
          books: books.filter((b) => b.section === s.id),
        })),
      };
    }),
  );

  summary = computed(() => {
    const all = this.volumes();
    const chapters = all.reduce((sum, v) => sum + v.read, 0);
    const finished = all.filter((v) => v.finished).length;
    return `${finished} of 66 books finished · ${chapters} of 1189 chapters read`;
  });

  ngOnInit() {
    // Without progress the books are still there, just without their bars.
    this.http.get<ChapterProgress[]>(`${environment.apiUrl}/api/readingprogress`).subscribe({
      next: (progress) => {
        const map = new Map<string, Set<number>>();
        for (const p of progress) {
          if (!map.has(p.book)) map.set(p.book, new Set());
          map.get(p.book)!.add(p.chapter);
        }
        this.readByBook.set(map);
      },
      error: () => {},
    });
  }

  label(v: Volume): string {
    const state = v.finished ? 'finished' : `${v.read} of ${v.chapters} chapters read`;
    return `${v.name}, ${state}${v.current ? ', reading now' : ''}`;
  }
}

function readLastRead(): { book: string; chapter: number } | null {
  try {
    const saved = JSON.parse(localStorage.getItem('lastRead') ?? 'null');
    return saved?.book && saved?.chapter ? saved : null;
  } catch {
    return null;
  }
}
