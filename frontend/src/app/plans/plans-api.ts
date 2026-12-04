import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, forkJoin, map, of, switchMap } from 'rxjs';
import { environment } from '../../environments/environment';
import { BOOK_NAMES } from '../bible/canon';

export interface Plan {
  id: number;
  title: string;
  description: string | null;
  startDate: string;
  createdAt: string;
}

export interface PlanTemplate {
  id: string;
  title: string;
  description: string;
  days: number;
  chapters: number;
}

export interface Reading {
  id: number;
  planId: number;
  book: string;
  startChapter: number;
  endChapter: number;
  dayNumber: number;
  isRead: boolean;
  readAt: string | null;
}

export interface PlanDay {
  day: number;
  readings: Reading[];
  done: boolean;
}

export interface PlanEntry {
  plan: Plan;
  days: PlanDay[];
}

@Injectable({ providedIn: 'root' })
export class PlansApi {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/api`;

  templates(): Observable<PlanTemplate[]> {
    return this.http.get<PlanTemplate[]>(`${this.base}/plans/templates`);
  }

  // Every plan with its days, newest first.
  entries(): Observable<PlanEntry[]> {
    return this.http
      .get<Plan[]>(`${this.base}/plans`)
      .pipe(
        switchMap((plans) =>
          plans.length === 0
            ? of([])
            : forkJoin(plans.map((plan) => this.entry(plan))).pipe(
                map((entries) =>
                  entries.sort((a, b) => b.plan.createdAt.localeCompare(a.plan.createdAt)),
                ),
              ),
        ),
      );
  }

  entryById(id: number): Observable<PlanEntry> {
    return this.http
      .get<Plan>(`${this.base}/plans/${id}`)
      .pipe(switchMap((plan) => this.entry(plan)));
  }

  start(templateId: string, startDate = toDateString(new Date())): Observable<Plan> {
    return this.http.post<Plan>(`${this.base}/plans/from-template`, { templateId, startDate });
  }

  deletePlan(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/plans/${id}`);
  }

  // Checks a whole day off (or back on); the readings already right are left.
  setDayDone(day: PlanDay, done: boolean): Observable<PlanDay> {
    const changing = day.readings.filter((r) => r.isRead !== done);
    if (changing.length === 0) return of({ ...day, done });
    return forkJoin(
      changing.map((r) => this.http.put<void>(`${this.base}/readings/${r.id}/toggle`, {})),
    ).pipe(
      map(() => ({
        ...day,
        done,
        readings: day.readings.map((r) => ({ ...r, isRead: done })),
      })),
    );
  }

  private entry(plan: Plan): Observable<PlanEntry> {
    return this.http
      .get<Reading[]>(`${this.base}/readings/plan/${plan.id}`)
      .pipe(map((readings) => ({ plan, days: groupDays(readings) })));
  }
}

export function groupDays(readings: Reading[]): PlanDay[] {
  const byDay = new Map<number, Reading[]>();
  for (const r of readings) {
    if (!byDay.has(r.dayNumber)) byDay.set(r.dayNumber, []);
    byDay.get(r.dayNumber)!.push(r);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => a - b)
    .map(([day, rs]) => ({ day, readings: rs, done: rs.every((r) => r.isRead) }));
}

// "Genesis 1–3", or "Psalms 5" for a single chapter.
export function formatReading(r: Pick<Reading, 'book' | 'startChapter' | 'endChapter'>): string {
  const name = BOOK_NAMES[r.book] ?? r.book;
  return r.startChapter === r.endChapter
    ? `${name} ${r.startChapter}`
    : `${name} ${r.startChapter}–${r.endChapter}`;
}

// The plan's start as a local date (it is stored as midnight UTC).
export function startOf(plan: Plan): Date {
  const [y, m, d] = plan.startDate.substring(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function dateOfDay(plan: Plan, day: number): Date {
  const date = startOf(plan);
  date.setDate(date.getDate() + day - 1);
  return date;
}

// Day 1 on the start date; 0 or less before it.
export function dayOf(plan: Plan, today = new Date()): number {
  const start = startOf(plan);
  const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((midnight.getTime() - start.getTime()) / 86_400_000) + 1;
}

export interface PlanStatus {
  day: number;
  total: number;
  doneDays: number;
  percent: number;
  today: PlanDay | null;
  // Days before today that are not checked off.
  behind: number;
  finished: boolean;
}

export function statusOf(entry: PlanEntry, now = new Date()): PlanStatus {
  const day = dayOf(entry.plan, now);
  const total = entry.days.length;
  const doneDays = entry.days.filter((d) => d.done).length;
  return {
    day,
    total,
    doneDays,
    percent: total ? (doneDays / total) * 100 : 0,
    today: entry.days.find((d) => d.day === day) ?? null,
    behind: entry.days.filter((d) => d.day < day && !d.done).length,
    finished: total > 0 && doneDays === total,
  };
}

export function formatDate(date: Date): string {
  return date.toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' });
}

function toDateString(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
