import { Component, input, output, signal } from '@angular/core';

// 1-5 stars. Clicking the current rating clears it.
@Component({
  selector: 'app-star-rating',
  template: `
    <div class="flex" role="radiogroup" aria-label="Rating" (mouseleave)="hover.set(0)">
      @for (star of stars; track star) {
        <button
          type="button"
          role="radio"
          [attr.aria-checked]="rating() === star"
          [attr.aria-label]="star + (star === 1 ? ' star' : ' stars')"
          [disabled]="readonly()"
          (click)="pick(star)"
          (mouseenter)="readonly() || hover.set(star)"
          class="p-0.5 text-xl leading-none disabled:cursor-default"
          [style.color]="
            star <= (hover() || rating() || 0) ? 'var(--color-accent)' : 'var(--color-border)'
          "
        >
          ★
        </button>
      }
    </div>
  `,
})
export class StarRating {
  rating = input<number | null>(null);
  readonly = input(false);
  rated = output<number | null>();

  readonly stars = [1, 2, 3, 4, 5];
  hover = signal(0);

  pick(star: number) {
    this.rated.emit(this.rating() === star ? null : star);
  }
}
