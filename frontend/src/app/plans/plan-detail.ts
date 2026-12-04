import {
  Component,
  ElementRef,
  OnInit,
  computed,
  inject,
  signal,
  afterRenderEffect,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Confirm } from '../layout/confirm';
import { LoadError } from '../layout/load-error';
import {
  PlanDay,
  PlanEntry,
  PlansApi,
  dateOfDay,
  formatDate,
  formatReading,
  statusOf,
} from './plans-api';

@Component({
  selector: 'app-plan-detail',
  imports: [LoadError, RouterLink],
  templateUrl: './plan-detail.html',
  styleUrl: './plan-detail.css',
})
export class PlanDetail implements OnInit {
  private api = inject(PlansApi);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private confirm = inject(Confirm);
  private host = inject(ElementRef<HTMLElement>);

  entry = signal<PlanEntry | null>(null);
  error = signal(false);
  saving = signal<number | null>(null);
  failed = signal(false);
  private scrolled = false;

  status = computed(() => {
    const e = this.entry();
    return e ? statusOf(e) : null;
  });

  rows = computed(() => {
    const e = this.entry();
    const today = this.status()?.day ?? 0;
    if (!e) return [];
    return e.days.map((d) => ({
      ...d,
      date: formatDate(dateOfDay(e.plan, d.day)),
      today: d.day === today,
      late: d.day < today && !d.done,
      readings: d.readings.map((r) => ({ ...r, label: formatReading(r) })),
    }));
  });

  // Open at today's day, not at day 1.
  private scrollToToday = afterRenderEffect(() => {
    if (this.scrolled || !this.rows().length) return;
    const row = (this.host.nativeElement as HTMLElement).querySelector('.day.today');
    if (row && typeof row.scrollIntoView === 'function') {
      row.scrollIntoView({ block: 'center' });
    }
    this.scrolled = true;
  });

  ngOnInit() {
    this.load();
  }

  load() {
    this.error.set(false);
    this.api.entryById(Number(this.route.snapshot.paramMap.get('id'))).subscribe({
      next: (entry) => this.entry.set(entry),
      error: () => this.error.set(true),
    });
  }

  toggle(day: PlanDay) {
    const e = this.entry();
    if (!e || this.saving() !== null) return;
    this.saving.set(day.day);
    this.failed.set(false);
    this.api.setDayDone(day, !day.done).subscribe({
      next: (updated) => {
        this.entry.set({
          ...e,
          days: e.days.map((d) => (d.day === updated.day ? updated : d)),
        });
        this.saving.set(null);
      },
      error: () => {
        this.failed.set(true);
        this.saving.set(null);
      },
    });
  }

  async remove() {
    const e = this.entry();
    if (!e) return;
    const ok = await this.confirm.ask({
      title: `Delete ${e.plan.title}?`,
      message: 'The plan and its checked days go. Chapters you have read stay read.',
      confirmLabel: 'Delete plan',
      danger: true,
    });
    if (!ok) return;
    this.api.deletePlan(e.plan.id).subscribe({
      next: () => this.router.navigate(['/bible/plans']),
      error: () => this.failed.set(true),
    });
  }
}
