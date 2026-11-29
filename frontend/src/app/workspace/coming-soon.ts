import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';

export interface ComingSoonData {
  title: string;
  description: string;
}

// Placeholder for sections that are in the menu but not built yet.
@Component({
  selector: 'app-coming-soon',
  template: `
    <div class="space-y-4">
      <h1 class="text-4xl font-bold">{{ page().title }}</h1>
      <p
        class="inline-block rounded-full px-3 py-1 text-sm"
        style="background: var(--color-surface); color: var(--color-muted)"
      >
        Coming soon
      </p>
      <p class="leading-relaxed max-w-prose" style="color: var(--color-muted)">
        {{ page().description }}
      </p>
    </div>
  `,
})
export class ComingSoon {
  private route = inject(ActivatedRoute);

  page = toSignal(this.route.data.pipe(map((d) => d['comingSoon'] as ComingSoonData)), {
    initialValue: { title: '', description: '' },
  });
}
