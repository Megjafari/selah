import { Component, ElementRef, afterNextRender, inject, input, signal } from '@angular/core';
import { NavIcon, NavIconName } from './nav-icon';

// What an empty page is for, in the middle of the window where it is seen
// at once: an icon, a title, a line of text and (as content) an action.
@Component({
  selector: 'app-empty-state',
  host: { '(window:resize)': 'fit()' },
  imports: [NavIcon],
  template: `
    <div class="empty" [style.min-height.px]="height()">
      <span class="empty-icon" aria-hidden="true">
        <app-nav-icon [name]="icon()" [size]="28" />
      </span>
      <h2 class="text-xl font-semibold">{{ title() }}</h2>
      <p class="empty-text">{{ text() }}</p>
      <div class="empty-actions">
        <ng-content />
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      min-height: 45vh;
      box-sizing: border-box;
      padding: 2.5rem 1.5rem;
      text-align: center;
    }

    .empty-icon {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 3.5rem;
      height: 3.5rem;
      margin-bottom: 0.5rem;
      border-radius: 999px;
      color: var(--color-accent);
      background: color-mix(in srgb, var(--color-accent) 12%, transparent);
    }

    .empty-text {
      max-width: 28rem;
      line-height: 1.6;
      color: var(--color-muted);
    }

    .empty-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 0.5rem;
      margin-top: 0.75rem;
    }

    .empty-actions:empty {
      display: none;
    }
  `,
})
export class EmptyState {
  icon = input.required<NavIconName>();
  title = input.required<string>();
  text = input('');

  private el = inject(ElementRef<HTMLElement>);
  // Tall enough that its middle is the middle of the window: as much room
  // below it as there is page above it.
  height = signal<number | null>(null);

  constructor() {
    afterNextRender(() => this.fit());
  }

  fit() {
    const top = this.el.nativeElement.getBoundingClientRect().top + window.scrollY;
    const height = window.innerHeight - 2 * top;
    this.height.set(height > 256 ? height : null);
  }
}
