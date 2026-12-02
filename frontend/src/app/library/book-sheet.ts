import { Component, DestroyRef, HostListener, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BookSearchResult, LibraryApi, LibraryBook, fromSearchResult } from './library-api';
import { BookCover } from './book-cover';

// A found book's details (cover, publisher, description) with a button to
// add it as want to read. A sheet from the bottom on phones, centred on desktop.
@Component({
  selector: 'app-book-sheet',
  imports: [BookCover, RouterLink],
  template: `
    <div class="sheet-backdrop" (click)="closed.emit()" aria-hidden="true"></div>
    <div class="sheet" role="dialog" aria-modal="true" [attr.aria-label]="book().title">
      <div class="flex gap-4 sm:gap-5">
        <app-book-cover
          class="w-24 sm:w-32 aspect-[2/3] drop-shadow-md"
          [coverId]="book().coverId"
          [url]="book().coverUrl"
          [title]="book().title"
        />
        <div class="flex-1 min-w-0 space-y-1">
          <h2 class="text-xl sm:text-2xl font-bold break-words">{{ book().title }}</h2>
          <p style="color: var(--color-muted)">{{ authors() }}</p>
          <p class="text-sm" style="color: var(--color-muted)">
            {{ book().publisher }}
            @if (book().publisher && book().firstPublishYear) {
              ·
            }
            {{ book().firstPublishYear }}
            @if (book().pageCount) {
              · {{ book().pageCount }} pages
            }
          </p>
          <div class="pt-2 flex flex-wrap gap-2">
            @if (mine(); as m) {
              <a
                [routerLink]="['/library/books', m.id]"
                class="rounded-lg px-3 py-1.5 text-sm"
                style="background: var(--color-accent); color: var(--color-on-accent)"
                >Open in your library</a
              >
            } @else {
              <button
                type="button"
                (click)="add()"
                [disabled]="adding()"
                class="rounded-lg px-3 py-1.5 text-sm disabled:opacity-50"
                style="background: var(--color-accent); color: var(--color-on-accent)"
              >
                {{ adding() ? 'Adding…' : 'Want to read' }}
              </button>
            }
            <button
              type="button"
              (click)="closed.emit()"
              class="rounded-lg px-3 py-1.5 text-sm"
              style="color: var(--color-muted)"
            >
              Close
            </button>
          </div>
          @if (error()) {
            <p role="alert" class="text-sm" style="color: #b3412e">{{ error() }}</p>
          }
        </div>
      </div>
      @if (book().description) {
        <p
          class="mt-5 text-sm leading-relaxed whitespace-pre-line overflow-y-auto overscroll-contain min-h-0"
        >
          {{ book().description }}
        </p>
      }
    </div>
  `,
  styles: `
    .sheet-backdrop {
      position: fixed;
      inset: 0;
      z-index: 60;
      background: rgb(0 0 0 / 0.3);
      /* A light blur: the page is still there, but out of focus. */
      backdrop-filter: blur(4px);
      -webkit-backdrop-filter: blur(4px);
      animation: fade-in 160ms ease;
    }

    .sheet {
      position: fixed;
      z-index: 61;
      left: 0;
      right: 0;
      bottom: 0;
      max-height: 85vh;
      display: flex;
      flex-direction: column;
      padding: 1.25rem;
      border-radius: 1rem 1rem 0 0;
      background: var(--color-surface);
      box-shadow: 0 -8px 32px rgb(0 0 0 / 0.2);
      animation: sheet-up 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
    }

    @media (min-width: 640px) {
      .sheet {
        left: 50%;
        right: auto;
        top: 50%;
        bottom: auto;
        width: min(40rem, calc(100vw - 2rem));
        max-height: 80vh;
        padding: 1.75rem;
        border-radius: 1rem;
        transform: translate(-50%, -50%);
        animation: fade-in 180ms ease;
      }
    }

    @keyframes fade-in {
      from {
        opacity: 0;
      }
    }

    @keyframes sheet-up {
      from {
        transform: translateY(100%);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .sheet,
      .sheet-backdrop {
        animation: none;
      }
    }
  `,
})
export class BookSheet {
  private api = inject(LibraryApi);

  book = input.required<BookSearchResult>();
  // The user's copy, when the book is already in the library.
  mine = input<LibraryBook | null>(null);

  closed = output<void>();
  added = output<LibraryBook>();

  adding = signal(false);
  error = signal('');

  constructor() {
    lockPageScroll(inject(DestroyRef));
  }

  authors(): string {
    return this.book().authors.join(', ') || 'Unknown author';
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    this.closed.emit();
  }

  add() {
    this.adding.set(true);
    this.error.set('');
    this.api.addBook(fromSearchResult(this.book(), 'wantToRead')).subscribe({
      next: (created) => {
        this.adding.set(false);
        this.added.emit(created);
      },
      error: () => {
        this.adding.set(false);
        this.error.set('Could not add the book.');
      },
    });
  }
}

// While the sheet is open the page behind it stays still. The scrollbar's
// width is kept as padding so the page doesn't jump sideways.
function lockPageScroll(destroyRef: DestroyRef) {
  const root = document.documentElement;
  const before = { overflow: root.style.overflow, paddingRight: root.style.paddingRight };
  const scrollbar = window.innerWidth - root.clientWidth;
  root.style.overflow = 'hidden';
  if (scrollbar > 0) root.style.paddingRight = `${scrollbar}px`;
  destroyRef.onDestroy(() => {
    root.style.overflow = before.overflow;
    root.style.paddingRight = before.paddingRight;
  });
}
