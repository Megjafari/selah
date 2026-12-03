import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';

// A row of books moved sideways with arrow buttons, a screenful at a time
// (or with a swipe on touch screens); no scrollbar. The books are <li>s
// given as content. Used by Discover and the Library overview.
@Component({
  selector: 'app-shelf',
  template: `
    <div class="shelf-wrap">
      @if (canSlide(-1)) {
        <button
          type="button"
          class="shelf-arrow prev"
          (click)="slide(-1)"
          [attr.aria-label]="label() + ', back'"
        >
          <svg
            viewBox="0 0 24 24"
            width="26"
            height="26"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
      }
      <ul class="shelf" #shelf (scroll)="moved()" [attr.aria-label]="label()">
        <ng-content />
      </ul>
      @if (canSlide(1)) {
        <button
          type="button"
          class="shelf-arrow next"
          (click)="slide(1)"
          [attr.aria-label]="label() + ', more'"
        >
          <svg
            viewBox="0 0 24 24"
            width="26"
            height="26"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      /* The width of a cover; the arrows are as tall as the covers. */
      --shelf-col: 9rem;
      --shelf-gap: 1rem;
    }

    @media (min-width: 640px) {
      :host {
        --shelf-col: 10.5rem;
        --shelf-gap: 1.25rem;
      }
    }

    .shelf-wrap {
      --wood: color-mix(in srgb, #8b6a47 84%, var(--color-bg));
      --wood-light: color-mix(in srgb, #b8956d 84%, var(--color-bg));
      --wood-dark: color-mix(in srgb, #5e432b 86%, var(--color-bg));
      --wood-top: color-mix(in srgb, #d9bb92 80%, var(--color-bg));
      --plank: 0.95rem;
      /* The plank's top, seen from a little above: the covers stand on it. */
      --lip: 0.4rem;

      position: relative;
      /* Keeps the row's negative top margin inside, so the plank and the
         arrows stay lined up with the covers. */
      display: flow-root;
    }

    /* The covers stand on a wooden plank, like the overview's shelves */
    .shelf-wrap::before {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      top: calc(var(--shelf-col) * 1.5 - var(--lip) * 0.6);
      height: var(--plank);
      border-radius: 2px;
      /* Its top going back into the shade, a lit front edge, the front */
      background: linear-gradient(
        to bottom,
        var(--wood-dark),
        var(--wood) calc(var(--lip) * 0.6),
        var(--wood-light) var(--lip),
        var(--wood-top) var(--lip),
        var(--wood-top) calc(var(--lip) + 1px),
        var(--wood) calc(var(--lip) + 3px),
        var(--wood) calc(100% - 3px),
        var(--wood-dark)
      );
      box-shadow: 0 6px 10px -6px rgb(0 0 0 / 0.35);
      pointer-events: none;
    }

    .shelf {
      position: relative;
    }

    .shelf {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: var(--shelf-col);
      gap: var(--shelf-gap);
      overflow-x: auto;
      /* A row that scrolls sideways also clips above it; this room keeps
         the top of a cover lifted on hover in view. */
      margin-top: -1rem;
      padding-top: 1rem;
      /* That room lies over the heading above; clicks pass through it to
         the heading, and only the books take them (see .shelf-item). */
      pointer-events: none;
      padding-bottom: 0.25rem;
      scrollbar-width: none;
    }

    .shelf::-webkit-scrollbar {
      display: none;
    }

    /* Tall, soft arrow buttons over the edges of the covers */
    .shelf-arrow {
      position: absolute;
      top: 0;
      z-index: 2;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 2.75rem;
      height: calc(var(--shelf-col) * 1.5);
      color: var(--color-text);
      border-radius: 0.5rem;
      background: color-mix(in srgb, var(--color-bg) 78%, transparent);
      backdrop-filter: blur(6px);
      opacity: 0;
      transition:
        opacity 180ms ease,
        background-color 180ms ease;
    }

    .shelf-arrow.prev {
      left: 0;
    }

    .shelf-arrow.next {
      right: 0;
    }

    .shelf-arrow svg {
      transition: transform 180ms ease;
    }

    .shelf-arrow:hover {
      background: color-mix(in srgb, var(--color-bg) 92%, transparent);
    }

    .shelf-arrow.prev:hover svg {
      transform: translateX(-2px) scale(1.12);
    }

    .shelf-arrow.next:hover svg {
      transform: translateX(2px) scale(1.12);
    }

    /* Shown when the row is hovered or a button has focus; always on touch. */
    .shelf-wrap:hover .shelf-arrow,
    .shelf-arrow:focus-visible {
      opacity: 1;
    }

    @media (hover: none) {
      .shelf-arrow {
        opacity: 1;
        width: 2.25rem;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .shelf-arrow,
      .shelf-arrow svg {
        transition: none;
      }
    }
  `,
  host: { '(window:resize)': 'moved()' },
})
export class Shelf {
  // Names the row for screen readers, e.g. "Up next".
  label = input.required<string>();

  private shelf = viewChild<ElementRef<HTMLElement>>('shelf');
  private scrolled = signal(0);
  private destroy = inject(DestroyRef);

  constructor() {
    // Books come and go (loading, adding): check the arrows again.
    afterNextRender(() => {
      this.moved();
      if (typeof MutationObserver === 'undefined') return;
      const watcher = new MutationObserver(() => this.moved());
      const el = this.shelf()?.nativeElement;
      if (el) watcher.observe(el, { childList: true });
      this.destroy.onDestroy(() => watcher.disconnect());
    });
  }

  moved() {
    this.scrolled.update((n) => n + 1);
  }

  // Whether there is more to see in that direction.
  canSlide(direction: 1 | -1): boolean {
    this.scrolled();
    const el = this.shelf()?.nativeElement;
    if (!el) return false;
    return direction < 0 ? el.scrollLeft > 4 : el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
  }

  slide(direction: 1 | -1) {
    const el = this.shelf()?.nativeElement;
    if (!el) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({
      left: direction * Math.max(el.clientWidth * 0.9, 200),
      behavior: reduce ? 'auto' : 'smooth',
    });
  }
}
