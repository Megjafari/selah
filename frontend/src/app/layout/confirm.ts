import {
  Component,
  ElementRef,
  Injectable,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';

export interface ConfirmOptions {
  title: string;
  message?: string;
  // The button that goes ahead, e.g. "Remove" or "Delete".
  confirmLabel: string;
  cancelLabel?: string;
  // Red for actions that throw something away.
  danger?: boolean;
}

interface Pending extends ConfirmOptions {
  resolve: (ok: boolean) => void;
}

// Asks before something is removed or changed for good, in the app's own
// dialog instead of the browser's: `if (await confirm.ask({...})) ...`.
@Injectable({ providedIn: 'root' })
export class Confirm {
  readonly pending = signal<Pending | null>(null);

  ask(options: ConfirmOptions): Promise<boolean> {
    // A second question answers the first with no.
    this.pending()?.resolve(false);
    return new Promise((resolve) => this.pending.set({ ...options, resolve }));
  }

  answer(ok: boolean) {
    const pending = this.pending();
    if (!pending) return;
    this.pending.set(null);
    pending.resolve(ok);
  }
}

// Shown once, in the app shell; draws whatever Confirm is asking.
@Component({
  selector: 'app-confirm-dialog',
  template: `
    @if (confirm.pending(); as q) {
      <div class="confirm-backdrop" (click)="confirm.answer(false)" aria-hidden="true"></div>
      <div
        #box
        class="confirm"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        [attr.aria-describedby]="q.message ? 'confirm-message' : null"
        (keydown)="onKey($event)"
      >
        <h2 id="confirm-title" class="text-lg font-semibold leading-snug">{{ q.title }}</h2>
        @if (q.message) {
          <p
            id="confirm-message"
            class="mt-2 text-sm leading-relaxed"
            style="color: var(--color-muted)"
          >
            {{ q.message }}
          </p>
        }
        <div class="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button type="button" class="confirm-cancel" (click)="confirm.answer(false)">
            {{ q.cancelLabel ?? 'Cancel' }}
          </button>
          <button
            type="button"
            class="confirm-ok"
            [class.danger]="q.danger"
            (click)="confirm.answer(true)"
          >
            {{ q.confirmLabel }}
          </button>
        </div>
      </div>
    }
  `,
  styles: `
    .confirm-backdrop {
      position: fixed;
      inset: 0;
      z-index: 80;
      background: rgb(0 0 0 / 0.35);
      backdrop-filter: blur(4px);
      -webkit-backdrop-filter: blur(4px);
      animation: fade-in 140ms ease;
    }

    .confirm {
      position: fixed;
      z-index: 81;
      left: 50%;
      top: 50%;
      width: min(26rem, calc(100vw - 2rem));
      padding: 1.5rem;
      border-radius: 1rem;
      background: var(--color-surface);
      color: var(--color-text);
      box-shadow: 0 16px 48px rgb(0 0 0 / 0.25);
      transform: translate(-50%, -50%);
      animation: pop-in 180ms cubic-bezier(0.2, 0.8, 0.2, 1);
    }

    .confirm-cancel,
    .confirm-ok {
      height: 2.5rem;
      padding: 0 1.125rem;
      border-radius: 0.5rem;
      font-size: 0.875rem;
      font-weight: 500;
      transition: filter 150ms ease;
    }

    .confirm-cancel {
      background: var(--color-bg);
      box-shadow: inset 0 0 0 1px var(--color-border);
    }

    .confirm-ok {
      background: var(--color-accent);
      color: var(--color-on-accent);
    }

    .confirm-ok.danger {
      background: #b3412e;
      color: #fff;
    }

    .confirm-cancel:hover,
    .confirm-ok:hover {
      filter: brightness(1.06);
    }

    .confirm-cancel:focus-visible,
    .confirm-ok:focus-visible {
      outline: 2px solid var(--color-accent);
      outline-offset: 2px;
    }

    @keyframes fade-in {
      from {
        opacity: 0;
      }
    }

    @keyframes pop-in {
      from {
        opacity: 0;
        transform: translate(-50%, -50%) scale(0.96);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .confirm,
      .confirm-backdrop {
        animation: none;
      }
    }
  `,
})
export class ConfirmDialog {
  readonly confirm = inject(Confirm);
  private box = viewChild<ElementRef<HTMLElement>>('box');
  private returnFocus: HTMLElement | null = null;

  constructor() {
    // Focus moves into the dialog (Cancel, the safe choice) and back to
    // where it was when the dialog closes.
    effect(() => {
      const open = this.confirm.pending() !== null;
      const box = this.box()?.nativeElement;
      if (open && box) {
        this.returnFocus ??= document.activeElement as HTMLElement | null;
        box.querySelector<HTMLElement>('.confirm-cancel')?.focus();
      } else if (!open && this.returnFocus) {
        this.returnFocus.focus?.();
        this.returnFocus = null;
      }
    });
  }

  onKey(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.confirm.answer(false);
    } else if (event.key === 'Tab') {
      // Keep Tab between the two buttons.
      const buttons = [...(this.box()?.nativeElement.querySelectorAll('button') ?? [])];
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next = (at + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
      event.preventDefault();
      buttons[next]?.focus();
    }
  }
}
