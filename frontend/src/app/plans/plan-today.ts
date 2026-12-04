import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  PlanDay,
  PlanEntry,
  PlansApi,
  dateOfDay,
  formatDate,
  formatReading,
  statusOf,
} from './plans-api';

// A plan at a glance: how far along it is, and today's reading to read and
// check off. Used on Plans and on the Bible overview.
@Component({
  selector: 'app-plan-today',
  imports: [RouterLink],
  templateUrl: './plan-today.html',
  styleUrl: './plan-today.css',
})
export class PlanToday {
  private api = inject(PlansApi);

  entry = input.required<PlanEntry>();
  days = linkedSignal(() => this.entry().days);
  saving = signal(false);
  failed = signal(false);

  status = computed(() => statusOf({ plan: this.entry().plan, days: this.days() }));
  startsOn = computed(() => formatDate(dateOfDay(this.entry().plan, 1)));
  readings = computed(() => (this.status().today?.readings ?? []).map(formatReading));
  firstReading = computed(() => this.status().today?.readings[0] ?? null);

  toggle(day: PlanDay) {
    if (this.saving()) return;
    this.saving.set(true);
    this.failed.set(false);
    this.api.setDayDone(day, !day.done).subscribe({
      next: (updated) => {
        this.days.update((days) => days.map((d) => (d.day === updated.day ? updated : d)));
        this.saving.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.saving.set(false);
      },
    });
  }
}
