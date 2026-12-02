import { Component, computed, input, output, signal } from '@angular/core';

// 0.5-5 stars, in half stars. Click the left half of a star for a half,
// the right half for a whole one; clicking the current rating clears it.
// With the keyboard it is a slider: arrows move half a star, Delete clears.
// Read-only, it shows just the stars given (★★★½), for lists.
@Component({
  selector: 'app-star-rating',
  template: `
    @if (readonly()) {
      <span class="stars" role="img" [attr.aria-label]="label(rating())">
        @for (star of shownStars(); track star) {
          <span class="star" [style.--fill]="fill(star, rating())">
            <span class="star-on" aria-hidden="true">★</span>★
          </span>
        }
      </span>
    } @else {
      <div
        class="stars editable"
        role="slider"
        tabindex="0"
        aria-label="Rating"
        aria-valuemin="0"
        aria-valuemax="5"
        [attr.aria-valuenow]="rating() ?? 0"
        [attr.aria-valuetext]="rating() ? label(rating()) : 'Not rated'"
        (keydown)="onKey($event)"
        (mouseleave)="hover.set(0)"
      >
        @for (star of stars; track star) {
          <span
            class="star"
            [style.--fill]="fill(star, hover() || rating())"
            (mousemove)="hover.set(at($event, star))"
            (click)="pick(at($event, star))"
          >
            <span class="star-on" aria-hidden="true">★</span>★
          </span>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
    }

    .stars {
      display: inline-flex;
      gap: 0.125rem;
      line-height: 1;
      color: var(--color-border);
    }

    .editable {
      font-size: var(--star-size, 1.75rem);
      border-radius: 0.375rem;
      cursor: pointer;
    }

    .editable:focus-visible {
      outline: 2px solid var(--color-accent);
      outline-offset: 3px;
    }

    .star {
      position: relative;
      display: inline-block;
      user-select: none;
    }

    .editable .star {
      transition: transform 120ms ease;
    }

    .editable .star:hover {
      transform: scale(1.12);
    }

    /* The lit part of a star: clipped to a half or the whole. */
    .star-on {
      position: absolute;
      inset: 0;
      overflow: hidden;
      width: calc(var(--fill, 0) * 100%);
      color: var(--color-accent);
    }

    @media (prefers-reduced-motion: reduce) {
      .editable .star {
        transition: none;
      }
    }
  `,
})
export class StarRating {
  rating = input<number | null>(null);
  readonly = input(false);
  rated = output<number | null>();

  readonly stars = [1, 2, 3, 4, 5];
  hover = signal(0);

  // Read-only: only as many stars as the rating reaches.
  shownStars = computed(() => this.stars.slice(0, Math.ceil(this.rating() ?? 0)));

  fill(star: number, value: number | null): number {
    return Math.max(0, Math.min(1, (value ?? 0) - (star - 1)));
  }

  // The left half of a star is a half star.
  at(event: MouseEvent, star: number): number {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    return event.clientX - box.left < box.width / 2 ? star - 0.5 : star;
  }

  pick(value: number) {
    this.rated.emit(this.rating() === value ? null : value);
  }

  onKey(event: KeyboardEvent) {
    const now = this.rating() ?? 0;
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        next = Math.min(5, now + 0.5);
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        next = now - 0.5;
        break;
      case 'End':
        next = 5;
        break;
      case 'Home':
      case 'Delete':
      case 'Backspace':
        next = 0;
        break;
      default:
        return;
    }
    event.preventDefault();
    const value = next > 0 ? next : null;
    if (value !== this.rating()) this.rated.emit(value);
  }

  label(value: number | null): string {
    return `${value ?? 0} of 5 stars`;
  }
}
