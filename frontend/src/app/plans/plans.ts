import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { LoadError } from '../layout/load-error';
import { PlanEntry, PlanTemplate, PlansApi, statusOf } from './plans-api';
import { PlanToday } from './plan-today';

@Component({
  selector: 'app-plans',
  imports: [LoadError, PlanToday],
  templateUrl: './plans.html',
  styleUrl: './plans.css',
})
export class Plans implements OnInit {
  private api = inject(PlansApi);
  private router = inject(Router);

  entries = signal<PlanEntry[]>([]);
  templates = signal<PlanTemplate[]>([]);
  loading = signal(true);
  error = signal(false);
  starting = signal<string | null>(null);
  startFailed = signal(false);

  active = computed(() => this.entries().filter((e) => !statusOf(e).finished));
  finished = computed(() => this.entries().filter((e) => statusOf(e).finished));

  ngOnInit() {
    this.load();
    this.api.templates().subscribe({ next: (t) => this.templates.set(t), error: () => {} });
  }

  load() {
    this.loading.set(true);
    this.error.set(false);
    this.api.entries().subscribe({
      next: (entries) => {
        this.entries.set(entries);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  perDay(t: PlanTemplate): string {
    const n = t.chapters / t.days;
    if (n === 1) return 'one chapter a day';
    return Number.isInteger(n) ? `${n} chapters a day` : `about ${Math.round(n)} chapters a day`;
  }

  start(t: PlanTemplate) {
    if (this.starting()) return;
    this.starting.set(t.id);
    this.startFailed.set(false);
    this.api.start(t.id).subscribe({
      next: (plan) => {
        this.starting.set(null);
        this.router.navigate(['/bible/plans', plan.id]);
      },
      error: () => {
        this.starting.set(null);
        this.startFailed.set(true);
      },
    });
  }
}
