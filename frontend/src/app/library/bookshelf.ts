import {
  ApplicationRef,
  Component,
  DestroyRef,
  ElementRef,
  afterEveryRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Chevron } from '../layout/chevron';
import { BookCover } from './book-cover';
import { LibraryBook, ReadingStatus } from './library-api';
import { PlantKind, ShelfPlant } from './shelf-plant';
import { ShelfTransition } from './shelf-transition';
import { SpineColors, inkOn, spineAuthor, spineHeight, spineTitle, spineWidth } from './spine';

export interface ShelfMove {
  book: LibraryBook;
  status: ReadingStatus;
}

interface ShelfDef {
  status: ReadingStatus;
  title: string;
  empty: string;
  seeAll: boolean;
  // A house plant at the end of the shelf, where there is room for it.
  plant?: PlantKind;
}

interface Press {
  book: LibraryBook;
  el: HTMLElement;
  x: number;
  y: number;
  dragging: boolean;
}

const SHELVES: ShelfDef[] = [
  {
    status: 'reading',
    title: 'Reading now',
    empty: 'Nothing in progress.',
    seeAll: false,
    plant: 'pot',
  },
  { status: 'wantToRead', title: 'Up next', empty: 'Nothing waiting.', seeAll: true },
  {
    status: 'finished',
    title: 'Finished',
    empty: 'No finished books yet.',
    seeAll: true,
    plant: 'trailing',
  },
];

// How long the book takes to turn its cover to you before the page opens.
const OPEN_MS = 460;
const COVER_WAIT_MS = 900;

// The Library overview as a bookcase: one shelf per reading status, books
// standing with their spines out. Hovering pulls a book out a little,
// clicking turns it to show the cover and opens it, and with a mouse a book
// can be dragged to another shelf to change its status.
@Component({
  selector: 'app-bookshelf',
  imports: [RouterLink, BookCover, Chevron, ShelfPlant],
  templateUrl: './bookshelf.html',
  styleUrl: './bookshelf.css',
})
export class Bookshelf {
  books = input.required<LibraryBook[]>();
  // A line for the plaque on top, e.g. "10 books · 4 finished this year".
  summary = input('');
  moved = output<ShelfMove>();

  private router = inject(Router);
  private appRef = inject(ApplicationRef);
  private transition = inject(ShelfTransition);
  private colors = inject(SpineColors);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    // Plants stand at the end of a shelf's last row only when the books
    // leave room for them; check after every change and when the page
    // is resized.
    afterEveryRender(() => this.placePlants());
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => this.placePlants());
      observer.observe(this.host.nativeElement);
      inject(DestroyRef).onDestroy(() => observer.disconnect());
    }
  }

  private placePlants() {
    for (const plant of this.host.nativeElement.querySelectorAll<HTMLElement>('.plant')) {
      const rows = plant.parentElement!;
      const items = [...rows.children].filter((el) => el !== plant);
      const last = items[items.length - 1];
      const end = last ? last.getBoundingClientRect().right : rows.getBoundingClientRect().left;
      const room = rows.getBoundingClientRect().right - end;
      // The plant, its margin from the side, and some air next to the books.
      const needed = plant.offsetWidth + plant.offsetWidth * 0.6;
      plant.classList.toggle('no-room', room < needed);
    }
  }

  readonly shelves = SHELVES;
  // Books whose cover is drawn (behind the spine): hovered or focused once.
  peeked = signal(new Set<number>());
  openingId = signal<number | null>(null);
  draggingId = signal<number | null>(null);
  dropTarget = signal<ReadingStatus | null>(null);
  // Books are named for a view transition only while one is dropped.
  settling = signal(false);

  private press: Press | null = null;
  private swallowClick = false;

  private byShelf = computed(() => {
    const map = new Map<ReadingStatus, LibraryBook[]>(SHELVES.map((s) => [s.status, []]));
    for (const book of this.books()) map.get(book.status)?.push(book);
    map.get('finished')!.sort((a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? ''));
    return map;
  });

  booksOn(status: ReadingStatus): LibraryBook[] {
    return this.byShelf().get(status) ?? [];
  }

  spine(book: LibraryBook) {
    const color = this.colors.color(book);
    return {
      color,
      ink: inkOn(color),
      width: spineWidth(book),
      height: spineHeight(book),
      title: spineTitle(book.title),
      author: spineAuthor(book.authors),
    };
  }

  peek(book: LibraryBook) {
    if (this.peeked().has(book.id)) return;
    this.peeked.update((set) => new Set(set).add(book.id));
  }

  // ---- Opening ----

  // A plain link (no routerLink), so the shelf decides when to navigate:
  // after the book has turned, and not at all after a drag. A click with a
  // modifier key opens a new tab as usual.
  open(event: MouseEvent, book: LibraryBook) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    if (this.swallowClick) {
      this.swallowClick = false;
      return;
    }
    if (this.openingId() !== null) return;
    const go = () =>
      this.router.navigate(['/library/books', book.id], { state: { from: 'overview' } });
    if (reducedMotion() || typeof document.startViewTransition !== 'function') {
      go();
      return;
    }
    const el = event.currentTarget as HTMLElement;
    this.peek(book);
    this.openingId.set(book.id);
    // The turn takes OPEN_MS; the page opens once the cover has loaded too,
    // so the cover that flies over is not blank (but waits no longer than
    // COVER_WAIT_MS).
    Promise.all([wait(OPEN_MS), coverLoaded(el, COVER_WAIT_MS)]).then(() => {
      this.transition.expect();
      go();
    });
  }

  // ---- Dragging to another shelf (mouse only) ----

  onPointerDown(event: PointerEvent, book: LibraryBook) {
    if (event.pointerType !== 'mouse' || event.button !== 0 || this.openingId() !== null) return;
    const el = event.currentTarget as HTMLElement;
    try {
      el.setPointerCapture(event.pointerId);
    } catch {
      // Not a live pointer (e.g. a synthetic event): moves still reach the book.
    }
    this.press = { book, el, x: event.clientX, y: event.clientY, dragging: false };
  }

  onPointerMove(event: PointerEvent) {
    const p = this.press;
    if (!p) return;
    const dx = event.clientX - p.x;
    const dy = event.clientY - p.y;
    if (!p.dragging) {
      if (Math.hypot(dx, dy) < 6) return;
      p.dragging = true;
      this.draggingId.set(p.book.id);
    }
    p.el.style.transform = `translate(${dx}px, ${dy}px) rotate(${Math.max(-8, Math.min(8, dx / 30))}deg)`;
    this.dropTarget.set(shelfAt(event.clientX, event.clientY, p.el));
  }

  onPointerUp(event: PointerEvent) {
    const p = this.press;
    this.press = null;
    if (!p?.dragging) return;
    this.swallowClick = true;
    // A click follows only when the pointer comes up over the book itself.
    setTimeout(() => (this.swallowClick = false), 0);
    const target = shelfAt(event.clientX, event.clientY, p.el);
    this.dropTarget.set(null);

    if (!target || target === p.book.status) {
      p.el.style.transition = 'transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1)';
      p.el.style.transform = '';
      setTimeout(() => {
        p.el.style.transition = '';
        this.draggingId.set(null);
      }, 220);
      return;
    }

    const settle = () => {
      p.el.style.transform = '';
      this.draggingId.set(null);
      this.moved.emit({ book: p.book, status: target });
      this.appRef.tick();
    };
    if (reducedMotion() || typeof document.startViewTransition !== 'function') {
      settle();
      return;
    }
    this.settling.set(true);
    this.appRef.tick();
    const t = document.startViewTransition(settle);
    t.finished.finally(() => this.settling.set(false));
  }

  onDragStart(event: DragEvent) {
    // Links are natively draggable; the shelf does its own dragging.
    event.preventDefault();
  }
}

// The shelf under the pointer, looking past the book being dragged.
function shelfAt(x: number, y: number, dragged: HTMLElement): ReadingStatus | null {
  for (const el of document.elementsFromPoint?.(x, y) ?? []) {
    if (dragged.contains(el)) continue;
    const shelf = (el as HTMLElement).closest?.('[data-shelf]');
    if (shelf) return shelf.getAttribute('data-shelf') as ReadingStatus;
  }
  return null;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Resolves when the book's cover image has loaded, or after `ms`.
async function coverLoaded(book: HTMLElement, ms: number): Promise<void> {
  const deadline = wait(ms);
  // The cover is drawn on the next render after the book is first peeked.
  await wait(0);
  const img = book.querySelector<HTMLImageElement>('.cover img');
  if (!img || img.complete) return;
  await Promise.race([
    deadline,
    new Promise<void>((resolve) => {
      img.addEventListener('load', () => resolve(), { once: true });
      img.addEventListener('error', () => resolve(), { once: true });
    }),
  ]);
}

function reducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}
