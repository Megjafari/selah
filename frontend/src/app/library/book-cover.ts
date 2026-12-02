import { Component, computed, input, signal } from '@angular/core';
import { coverUrl } from './library-api';

// A book's cover (Google Books or Open Library), or a plain tile with the
// title when there is none (or it fails to load). Google covers are asked
// for at the width they are shown (fife=w…), so they are sharp. A priority
// cover (the one a page is about) loads first and appears at once, without
// fading in.
@Component({
  selector: 'app-book-cover',
  host: { class: 'block shrink-0' },
  styles: `
    .fade {
      transition: opacity 300ms ease;
    }
    @media (prefers-reduced-motion: reduce) {
      .fade {
        transition: none;
      }
    }
  `,
  template: `
    @if (src() && !failed()) {
      <img
        [src]="src()"
        [alt]="'Cover of ' + title()"
        [attr.loading]="priority() ? 'eager' : 'lazy'"
        [attr.fetchpriority]="priority() ? 'high' : null"
        decoding="async"
        [attr.crossorigin]="url() ? null : 'anonymous'"
        (load)="loaded.set(true)"
        (error)="failed.set(true)"
        class="w-full h-full object-cover rounded-md"
        [class.fade]="!priority()"
        [class.opacity-0]="!priority() && !loaded()"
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
  // Pixels wide to ask Google Books for (about twice the shown width).
  width = input(400);
  priority = input(false);

  failed = signal(false);
  loaded = signal(false);
  src = computed(() => {
    const url = this.url();
    return url ? sizedGoogleCover(url, this.width()) : coverUrl(this.coverId(), this.size());
  });
}

// Google Books serves a cover at any width with fife=w…; other URLs as they are.
export function sizedGoogleCover(url: string, width: number): string {
  if (!url.startsWith('https://books.google.com/')) return url;
  const base = url.replace(/&fife=[^&]*/g, '');
  return `${base}&fife=w${Math.round(width)}`;
}
