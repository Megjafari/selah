import { Component, inject, signal, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

interface ChapterProgress {
  book: string;
  chapter: number;
  readAt: string;
}

interface BookRange {
  book: string;
  ranges: string;
}

interface DayGroup {
  date: string;
  books: BookRange[];
}

@Component({
  selector: 'app-reading-history',
  imports: [],
  templateUrl: './reading-history.html',
  styleUrl: './reading-history.css',
})
export class ReadingHistory implements OnInit {
  private http = inject(HttpClient);

  days = signal<DayGroup[]>([]);

  ngOnInit() {
    this.http
      .get<ChapterProgress[]>(`${environment.apiUrl}/api/readingprogress`)
      .subscribe((data) => this.days.set(this.groupByDay(data)));
  }

  private groupByDay(progress: ChapterProgress[]): DayGroup[] {
    // Group by date → book → list of chapters
    const byDate = new Map<string, Map<string, number[]>>();

    for (const p of progress) {
      const date = p.readAt.substring(0, 10);
      if (!byDate.has(date)) byDate.set(date, new Map());
      const books = byDate.get(date)!;
      if (!books.has(p.book)) books.set(p.book, []);
      books.get(p.book)!.push(p.chapter);
    }

    return Array.from(byDate.entries())
      .map(([date, books]) => ({
        date,
        books: Array.from(books.entries()).map(([book, chapters]) => ({
          book,
          ranges: this.collapseToRanges(chapters),
        })),
      }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  // Turns [1,2,3,5,6] into "1–3, 5–6"
  private collapseToRanges(chapters: number[]): string {
    const sorted = [...chapters].sort((a, b) => a - b);
    const parts: string[] = [];
    let start = sorted[0];
    let prev = sorted[0];

    for (let i = 1; i <= sorted.length; i++) {
      if (sorted[i] === prev + 1) {
        prev = sorted[i];
      } else {
        parts.push(start === prev ? `${start}` : `${start}–${prev}`);
        start = sorted[i];
        prev = sorted[i];
      }
    }

    return parts.join(', ');
  }
}