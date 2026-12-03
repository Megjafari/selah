import {
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

export interface SelectOption {
  value: string;
  label: string;
  // Options with the same group are listed under it, in order.
  group?: string;
}

let nextId = 0;

// A dropdown in the app's own style, in place of the browser's <select>.
// A button shows the chosen option; the list opens under it (or above, near
// the bottom of the screen) and works with the mouse and the keyboard:
// arrows, Home/End, Enter, Escape and the first letter of an option.
@Component({
  selector: 'app-select',
  host: {
    class: 'select-menu',
    '[attr.data-tone]': 'tone()',
    '(document:pointerdown)': 'onOutside($event)',
  },
  template: `
    <button
      #trigger
      type="button"
      class="select-trigger"
      aria-haspopup="listbox"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="listId"
      [attr.aria-label]="label() + ': ' + (selected()?.label ?? '')"
      (click)="toggle()"
      (keydown)="onTriggerKey($event)"
    >
      <span class="select-value">{{ selected()?.label ?? placeholder() }}</span>
      <svg
        class="select-chevron"
        viewBox="0 0 24 24"
        width="14"
        height="14"
        fill="none"
        stroke="currentColor"
        stroke-width="2.25"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M6 9l6 6 6-6" />
      </svg>
    </button>
    @if (open()) {
      <ul
        #list
        class="select-list"
        [class.up]="openUp()"
        [class.end]="alignEnd()"
        role="listbox"
        tabindex="-1"
        [id]="listId"
        [attr.aria-label]="label()"
        [attr.aria-activedescendant]="listId + '-' + active()"
        (keydown)="onListKey($event)"
      >
        @for (option of options(); track option.value; let i = $index) {
          @if (option.group && option.group !== options()[i - 1]?.group) {
            <li class="select-group" role="presentation">{{ option.group }}</li>
          }
          <li
            role="option"
            class="select-option"
            [id]="listId + '-' + i"
            [class.active]="i === active()"
            [attr.aria-selected]="option.value === value()"
            (pointerenter)="active.set(i)"
            (click)="choose(i)"
          >
            <span class="truncate">{{ option.label }}</span>
            @if (option.value === value()) {
              <svg
                viewBox="0 0 24 24"
                width="14"
                height="14"
                fill="none"
                stroke="currentColor"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12l5 5 9-11" />
              </svg>
            }
          </li>
        }
      </ul>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: inline-flex;
      min-width: 0;
    }

    .select-trigger {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      width: 100%;
      height: 2.25rem;
      padding: 0 0.75rem 0 0.875rem;
      border-radius: 0.5rem;
      font-size: 0.875rem;
      text-align: left;
      color: var(--color-text);
      background: var(--color-surface);
      box-shadow: inset 0 0 0 1px var(--color-border);
      cursor: pointer;
      transition:
        filter 150ms ease,
        box-shadow 150ms ease;
    }

    :host([data-tone='bg']) .select-trigger {
      background: var(--color-bg);
    }

    :host([data-tone='accent']) .select-trigger {
      font-weight: 500;
      color: var(--color-on-accent);
      background: var(--color-accent);
      box-shadow: none;
    }

    .select-trigger:hover {
      filter: brightness(1.04);
    }

    .select-trigger:focus-visible {
      outline: 2px solid var(--color-accent);
      outline-offset: 2px;
    }

    .select-value {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .select-chevron {
      flex: none;
      transition: transform 150ms ease;
    }

    .select-trigger[aria-expanded='true'] .select-chevron {
      transform: rotate(180deg);
    }

    .select-list {
      position: absolute;
      z-index: 70;
      top: calc(100% + 0.375rem);
      left: 0;
      min-width: max(100%, 11rem);
      max-width: min(22rem, calc(100vw - 2rem));
      max-height: 18rem;
      overflow-y: auto;
      padding: 0.3125rem;
      border-radius: 0.75rem;
      background: var(--color-surface);
      color: var(--color-text);
      box-shadow:
        0 0 0 1px var(--color-border),
        0 12px 32px rgb(0 0 0 / 0.18);
      outline: none;
      animation: list-in 140ms cubic-bezier(0.2, 0.8, 0.2, 1);
      transform-origin: top;
    }

    /* Near the right edge the list lines up with the trigger's right side. */
    .select-list.end {
      left: auto;
      right: 0;
    }

    .select-list.up {
      top: auto;
      bottom: calc(100% + 0.375rem);
      transform-origin: bottom;
    }

    .select-group {
      padding: 0.5rem 0.625rem 0.25rem;
      font-size: 0.6875rem;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--color-muted);
    }

    .select-option {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.4375rem 0.625rem;
      border-radius: 0.5rem;
      font-size: 0.875rem;
      cursor: pointer;
    }

    .select-option.active {
      background: color-mix(in srgb, var(--color-accent) 14%, transparent);
    }

    .select-option[aria-selected='true'] {
      font-weight: 600;
    }

    @keyframes list-in {
      from {
        opacity: 0;
        transform: scaleY(0.96);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .select-list,
      .select-chevron {
        animation: none;
        transition: none;
      }
    }
  `,
})
export class SelectMenu {
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private list = viewChild<ElementRef<HTMLElement>>('list');

  options = input.required<SelectOption[]>();
  value = input<string>('');
  // What the dropdown chooses, for screen readers: "Reading status".
  label = input.required<string>();
  placeholder = input('Choose…');
  // surface (default), bg (on a surface) or accent (a filled button).
  tone = input<'surface' | 'bg' | 'accent'>('surface');
  changed = output<string>();

  readonly listId = `select-${nextId++}`;
  open = signal(false);
  openUp = signal(false);
  alignEnd = signal(false);
  active = signal(0);
  selected = computed(() => this.options().find((o) => o.value === this.value()));

  toggle() {
    if (this.open()) this.close();
    else this.show();
  }

  private show() {
    const at = this.options().findIndex((o) => o.value === this.value());
    this.active.set(Math.max(0, at));
    // Open upwards when there is no room for the list below.
    const rect = this.trigger().nativeElement.getBoundingClientRect();
    this.openUp.set(rect.bottom + 300 > innerHeight && rect.top > 300);
    // The list can grow to 22rem; keep it on screen.
    this.alignEnd.set(rect.left + 22 * 16 > innerWidth - 16);
    this.open.set(true);
    setTimeout(() => {
      const list = this.list()?.nativeElement;
      list?.focus();
      this.scrollToActive();
    });
  }

  close(refocus = true) {
    if (!this.open()) return;
    this.open.set(false);
    if (refocus) this.trigger().nativeElement.focus();
  }

  choose(index: number) {
    const option = this.options()[index];
    this.close();
    if (option && option.value !== this.value()) this.changed.emit(option.value);
  }

  onTriggerKey(event: KeyboardEvent) {
    if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault();
      this.show();
    }
  }

  onListKey(event: KeyboardEvent) {
    const count = this.options().length;
    const move = (to: number) => {
      event.preventDefault();
      this.active.set(Math.min(count - 1, Math.max(0, to)));
      this.scrollToActive();
    };
    switch (event.key) {
      case 'ArrowDown':
        return move(this.active() + 1);
      case 'ArrowUp':
        return move(this.active() - 1);
      case 'Home':
        return move(0);
      case 'End':
        return move(count - 1);
      case 'Enter':
      case ' ':
        event.preventDefault();
        return this.choose(this.active());
      case 'Escape':
        event.preventDefault();
        return this.close();
      case 'Tab':
        return this.close(false);
    }
    // Jump to the next option starting with the letter typed.
    if (event.key.length === 1 && !event.metaKey && !event.ctrlKey) {
      const letter = event.key.toLowerCase();
      const options = this.options();
      for (let step = 1; step <= count; step++) {
        const i = (this.active() + step) % count;
        if (options[i].label.toLowerCase().startsWith(letter)) return move(i);
      }
    }
  }

  onOutside(event: PointerEvent) {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.close(false);
  }

  private scrollToActive() {
    const list = this.list()?.nativeElement;
    list?.querySelector(`#${this.listId}-${this.active()}`)?.scrollIntoView?.({ block: 'nearest' });
  }
}
