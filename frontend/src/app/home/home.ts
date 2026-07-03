import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DecimalPipe } from '@angular/common';
import { environment } from '../../environments/environment';

interface Stats {
  chaptersRead: number;
  totalChapters: number;
  percentComplete: number;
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

interface MonthLabel {
  label: string;
  column: number;
}

@Component({
  selector: 'app-home',
  imports: [DecimalPipe],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home implements OnInit {
  private http = inject(HttpClient);

  stats = signal<Stats | null>(null);
  streak = signal(0);
  grid = signal<Day[]>([]);
  monthLabels = signal<MonthLabel[]>([]);

  totalChaptersThisYear = computed(() =>
    this.grid().reduce((sum, d) => sum + d.count, 0),
  );

  ngOnInit() {
    this.http
      .get<Stats>(`${environment.apiUrl}/api/readingprogress/stats`)
      .subscribe((data) => this.stats.set(data));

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

  // Build 53 weeks x 7 days ending today. Start on the Sunday
  // on/before 364 days ago so columns line up as calendar weeks.
  private buildGrid(activity: Activity[]): Day[] {
    const counts = new Map(activity.map((a) => [a.date, a.chaptersRead]));
    const days: Day[] = [];

    const end = new Date();
    const start = new Date(end);
    start.setDate(end.getDate() - 364);
    // Back up to the previous Sunday so the grid starts on a week boundary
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

  // One label per month, positioned at the column where that month starts.
  private buildMonthLabels(grid: Day[]): MonthLabel[] {
    const labels: MonthLabel[] = [];
    const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    let lastMonth = -1;

    grid.forEach((day, i) => {
      const month = new Date(day.date).getMonth();
      const column = Math.floor(i / 7);
      if (month !== lastMonth) {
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