import { Component, computed, input, signal } from '@angular/core';
import { coverUrl } from './library-api';

// A book's cover (Google Books or Open Library), or a plain tile with the
// title when there is none (or it fails to load).
@Component({
  selector: 'app-book-cover',
  host: { class: 'block shrink-0' },
  template: `
    @if (src() && !failed()) {
      <img
        [src]="src()"
        [alt]="'Cover of ' + title()"
        loading="lazy"
        decoding="async"
        [attr.crossorigin]="url() ? null : 'anonymous'"
        (load)="loaded.set(true)"
        (error)="failed.set(true)"
        class="w-full h-full object-cover rounded-md transition-opacity duration-300"
        [class.opacity-0]="!loaded()"
        style="background: var(--glass-bg)"
      />
    } @else {
      <div
        class="w-full h-full rounded-md flex items-center justify-center p-1.5 text-center overflow-hidden"
        style="background: var(--color-bg); color: var(--color-muted)"
        aria-hidden="true"
      >
        <span class="text-[10px] leading-tight line-clamp-4">{{ title() }}</span>
      </div>
    }
  `,
})
export class BookCover {
  coverId = input<number | null>(null);
  // A full image URL (Google Books); used before coverId.
  url = input<string | null | undefined>(null);
  title = input('');
  size = input<'S' | 'M' | 'L'>('M');

  failed = signal(false);
  loaded = signal(false);
  src = computed(() => this.url() || coverUrl(this.coverId(), this.size()));
}
