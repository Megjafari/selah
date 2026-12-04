import { Component, input, output } from '@angular/core';

// Shown in place of something that could not be loaded, with a way to try
// again: `<app-load-error title="…" (retry)="load()" />`.
@Component({
  selector: 'app-load-error',
  template: `
    <div class="load-error" role="alert">
      <svg
        class="load-error-icon"
        viewBox="0 0 24 24"
        width="22"
        height="22"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 8v5M12 16.5v.01" />
        <path
          d="M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0z"
        />
      </svg>
      <p class="load-error-title">{{ title() }}</p>
      <p class="load-error-text">{{ text() }}</p>
      <button type="button" class="load-error-retry" (click)="retry.emit()">Try again</button>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .load-error {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.375rem;
      padding: 2rem 1.5rem;
      border-radius: 1rem;
      text-align: center;
      background: var(--color-surface);
    }

    .load-error-icon {
      margin-bottom: 0.25rem;
      color: var(--color-muted);
    }

    .load-error-title {
      font-weight: 600;
    }

    .load-error-text {
      max-width: 28rem;
      font-size: 0.875rem;
      line-height: 1.6;
      color: var(--color-muted);
    }

    .load-error-retry {
      margin-top: 0.75rem;
      height: 2.25rem;
      padding: 0 1rem;
      border-radius: 999px;
      font-size: 0.875rem;
      font-weight: 500;
      color: var(--color-on-accent);
      background: var(--color-accent);
      transition: filter 150ms ease;
    }

    .load-error-retry:hover {
      filter: brightness(1.06);
    }

    .load-error-retry:focus-visible {
      outline: 2px solid var(--color-accent);
      outline-offset: 2px;
    }
  `,
})
export class LoadError {
  title = input('Could not load this');
  text = input(
    'The Bible text comes from API.Bible, which did not answer. Check your connection and try again.',
  );
  retry = output<void>();
}
