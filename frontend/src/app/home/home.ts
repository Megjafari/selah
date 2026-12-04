import {
  Component,
  ElementRef,
  OnInit,
  afterRenderEffect,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { environment } from '../../environments/environment';
import { BOOK_NAMES } from '../bible/canon';
import { Note, NotesApi, formatReference } from '../notes/notes-api';
import { highlightColor } from '../reader/reader';
import { PlanEntry, PlansApi, statusOf } from '../plans/plans-api';
import { PlanToday } from '../plans/plan-today';

interface Stats {
  chaptersRead: number;
  totalChapters: number;
  percentComplete: number;
}

interface TestamentStats {
  chaptersRead: number;
  totalChapters: number;
  chapterPercent: number;
  booksRead: number;
  totalBooks: number;
}

interface FullStats {
  oldTestament: TestamentStats;
  newTestament: TestamentStats;
  wholeBible: TestamentStats;
}

interface Activity {
  date: string;
  chaptersRead: number;
}

interface Day {
  date: string;
  count: number;
  level: number;
}

interface Highlight {
  id: number;
  color: string;
  book: string;
  chapter: number;
  startVerse: number;
  endVerse: number;
  createdAt: string;
}

interface LastRead {
  book: string;
  chapter: number;
}

interface MonthLabel {
  label: string;
  column: number;
}

@Component({
  selector: 'app-home',
  imports: [DecimalPipe, RouterLink, PlanToday],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home implements OnInit {
  private http = inject(HttpClient);
  private notesApi = inject(NotesApi);
  private plansApi = inject(PlansApi);

  lastRead = signal<LastRead | null>(readLastRead());
  highlights = signal<Highlight[]>([]);
  notes = signal<Note[]>([]);
  private plans = signal<PlanEntry[]>([]);

  // The newest plan that has a reading today.
  todayPlan = computed(() => this.plans().find((e) => statusOf(e).today !== null) ?? null);
  fullStats = signal<FullStats | null>(null);
  streak = signal(0);
  grid = signal<Day[]>([]);
  monthLabels = signal<MonthLabel[]>([]);

  totalChaptersThisYear = computed(() => this.grid().reduce((sum, d) => sum + d.count, 0));

  private graph = viewChild<ElementRef<HTMLElement>>('graph');

  // The newest days are on the right; start there on narrow screens.
  private scrollGraph = afterRenderEffect(() => {
    const el = this.graph()?.nativeElement;
    if (el && this.grid().length) el.scrollLeft = el.scrollWidth;
  });

  lastReadName = computed(() => {
    const last = this.lastRead();
    return last ? `${BOOK_NAMES[last.book] ?? last.book} ${last.chapter}` : null;
  });

  readToday = computed(() => {
    const today = this.toDateString(new Date());
    return this.grid().find((d) => d.date === today)?.count ?? 0;
  });

  recentHighlights = computed(() =>
    [...this.highlights()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 4)
      .map((h) => ({
        ...h,
        reference: formatReference(h, BOOK_NAMES),
        swatch: highlightColor(h.color),
      })),
  );

  recentNotes = computed(() =>
    this.notes()
      .slice(0, 3)
      .map((n) => ({ ...n, reference: formatReference(n, BOOK_NAMES) })),
  );

  ngOnInit() {
    this.http
      .get<Highlight[]>(`${environment.apiUrl}/api/highlights`)
      .subscribe({ next: (data) => this.highlights.set(data), error: () => {} });

    this.plansApi
      .entries()
      .subscribe({ next: (entries) => this.plans.set(entries), error: () => {} });

    this.notesApi
      .listNotes({ workspace: 'bible' })
      .subscribe({ next: (data) => this.notes.set(data), error: () => {} });

    this.http
      .get<FullStats>(`${environment.apiUrl}/api/readingprogress/full-stats`)
      .subscribe((data) => this.fullStats.set(data));

    this.http
      .get<Activity[]>(`${environment.apiUrl}/api/readingprogress/activity`)
      .subscribe((data) => {
        this.streak.set(this.calculateStreak(data));
        const grid = this.buildGrid(data);
        this.grid.set(grid);
        this.monthLabels.set(this.buildMonthLabels(grid));
      });
  }

  private calculateStreak(activity: Activity[]): number {
    if (activity.length === 0) return 0;
    const days = new Set(activity.map((a) => a.date));

    let current = new Date();
    if (!days.has(this.toDateString(current))) {
      current.setDate(current.getDate() - 1);
    }

    let streak = 0;
    while (days.has(this.toDateString(current))) {
      streak++;
      current.setDate(current.getDate() - 1);
    }
    return streak;
  }

  private buildGrid(activity: Activity[]): Day[] {
    const counts = new Map(activity.map((a) => [a.date, a.chaptersRead]));
    const days: Day[] = [];

    const end = new Date();
    const start = new Date(end);
    start.setDate(end.getDate() - 364);
    start.setDate(start.getDate() - start.getDay());

    const cursor = new Date(start);
    while (cursor <= end) {
      const date = this.toDateString(cursor);
      const count = counts.get(date) ?? 0;
      days.push({ date, count, level: this.levelFor(count) });
      cursor.setDate(cursor.getDate() + 1);
    }
    return days;
  }

  private buildMonthLabels(grid: Day[]): MonthLabel[] {
    const labels: MonthLabel[] = [];
    const names = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    let lastMonth = -1;

    grid.forEach((day, i) => {
      const month = new Date(day.date).getMonth();
      const column = Math.floor(i / 7);
      if (month !== lastMonth) {
        // A month that starts right after the first column would sit on top
        // of the first label, so the cut-off first month gives way.
        const prev = labels.at(-1);
        if (prev && column - prev.column < 3) labels.pop();
        labels.push({ label: names[month], column });
        lastMonth = month;
      }
    });
    return labels;
  }

  private levelFor(count: number): number {
    if (count === 0) return 0;
    if (count <= 2) return 1;
    if (count <= 5) return 2;
    if (count <= 10) return 3;
    return 4;
  }

  private toDateString(date: Date): string {
    return date.toISOString().substring(0, 10);
  }
}

function readLastRead(): LastRead | null {
  try {
    const saved = JSON.parse(localStorage.getItem('lastRead') ?? 'null');
    return saved?.book && saved?.chapter ? saved : null;
  } catch {
    return null;
  }
}
