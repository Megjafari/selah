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
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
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

// A shelf's books in a new order, first to last.
export interface ShelfOrder {
  status: ReadingStatus;
  bookIds: number[];
}

// Where a book dragged along its own shelf would go: before one book, or
// after the last one of a row.
interface InsertAt {
  before?: number;
  after?: number;
  index: number;
}

interface ShelfDef {
  status: ReadingStatus;
  title: string;
  empty: string;
  seeAll: boolean;
  // A house plant at the end of the shelf, where there is room for it.
  plant?: PlantKind;
}

// A book taken off the shelf with a right-click, its cover turned to you.
interface Lifted {
  book: LibraryBook;
  // The book on the shelf, where it flies from and back to.
  el: HTMLElement;
  // Named for the view transition into the book's page.
  opening: boolean;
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
// A shelf with this many books has a few of its last ones laid flat in a pile.
const PILE_FROM = 14;

// Taking a book off the shelf and putting it back.
const LIFT_MS = 750;
const PUT_BACK_MS = 550;
const COVER_WAIT_MS = 900;

// The Library overview as a bookcase: one shelf per reading status, books
// standing with their spines out. Hovering pulls a book out a little,
// clicking turns it to show the cover and opens it, and with a mouse a book
// can be dragged to another shelf to change its status, or along its own
// shelf to put it somewhere else. A right-click takes
// a book off the shelf and shows its cover, to open it or put it back.
@Component({
  selector: 'app-bookshelf',
  imports: [RouterLink, NgTemplateOutlet, BookCover, Chevron, ShelfPlant],
  templateUrl: './bookshelf.html',
  styleUrl: './bookshelf.css',
})
export class Bookshelf {
  books = input.required<LibraryBook[]>();
  // A line for the plaque on top, e.g. "10 books · 4 finished this year".
  summary = input('');
  moved = output<ShelfMove>();
  reordered = output<ShelfOrder>();

  private router = inject(Router);
  private appRef = inject(ApplicationRef);
  private transition = inject(ShelfTransition);
  private colors = inject(SpineColors);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private liftBox = viewChild<ElementRef<HTMLElement>>('lift');

  constructor() {
    // Plants stand at the end of a shelf's last row only when the books
    // leave room for them; check after every change and when the page
    // is resized.
    afterEveryRender(() => this.arrange());
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => this.arrange());
      observer.observe(this.host.nativeElement);
      inject(DestroyRef).onDestroy(() => observer.disconnect());
    }
  }

  private arrange() {
    this.placePlants();
    this.leanBooks();
  }

  // Not every book stands straight. Where a shelf's last row has room, its
  // last book leans back against its neighbour; here and there a book in a
  // full row stands a little crooked. Which ones and how much comes from the
  // book's id, so a book leans the same way every time.
  private leanBooks() {
    for (const rows of this.host.nativeElement.querySelectorAll<HTMLElement>('.rows')) {
      const slots = [...rows.querySelectorAll<HTMLElement>(':scope > .slot')];
      const plant = rows.querySelector<HTMLElement>(':scope > .plant:not(.no-room)');
      const hasPile = rows.querySelector(':scope > .pile') !== null;
      const right = rows.getBoundingClientRect().right - (plant ? plant.offsetWidth * 1.8 : 0);
      slots.forEach((slot, i) => {
        const book = slot.querySelector<HTMLElement>('.book');
        if (!book) return;
        const id = Number(slot.dataset['id']);
        const r = slot.getBoundingClientRect();
        const next = slots[i + 1]?.getBoundingClientRect();
        const prev = slots[i - 1]?.getBoundingClientRect();
        const endOfRow = !next || next.top > r.top + 1;
        const startOfRow = !prev || prev.top < r.top - 1;
        let lean = 0;
        if (endOfRow && i === slots.length - 1 && !hasPile && !startOfRow) {
          // Leans left against its neighbour, if it has the room to.
          const angle = 4 + (hash(id) % 4);
          const needed = book.offsetHeight * Math.sin((angle * Math.PI) / 180) + 4;
          if (hash(id) % 3 !== 0 && right - r.right >= needed) lean = -angle;
        } else if (!endOfRow && !startOfRow && hash(id) % 9 === 0) {
          lean = hash(id) % 2 ? 1.2 : -1.2;
        }
        book.classList.toggle('leaning', lean < -2);
        book.classList.toggle('crooked', lean !== 0 && lean >= -2);
        book.style.setProperty('--lean', `${lean}deg`);
      });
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
  insertAt = signal<InsertAt | null>(null);
  // Books are named for a view transition only while one is dropped.
  settling = signal(false);

  lifted = signal<Lifted | null>(null);
  private putting = false;

  private press: Press | null = null;
  private swallowClick = false;

  private byShelf = computed(() => {
    const map = new Map<ReadingStatus, LibraryBook[]>(SHELVES.map((s) => [s.status, []]));
    for (const book of this.books()) map.get(book.status)?.push(book);
    // Books the user has not placed first (newest first; the newest
    // finished first on Finished), then the placed ones in their order.
    map.get('finished')!.sort((a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? ''));
    for (const books of map.values()) {
      books.sort((a, b) => {
        const pa = a.shelfPosition ?? null;
        const pb = b.shelfPosition ?? null;
        if (pa === null || pb === null) return (pa === null ? 0 : 1) - (pb === null ? 0 : 1);
        return pa - pb;
      });
    }
    return map;
  });

  booksOn(status: ReadingStatus): LibraryBook[] {
    return this.byShelf().get(status) ?? [];
  }

  // On a full shelf its last two or three books lie in a pile at the end;
  // the rest stand.
  private piles = computed(() => {
    const map = new Map<ReadingStatus, LibraryBook[]>();
    for (const shelf of SHELVES) {
      const books = this.booksOn(shelf.status);
      const count = books.length >= PILE_FROM ? 2 + (hash(books.length) % 2) : 0;
      map.set(shelf.status, count ? books.slice(-count) : []);
    }
    return map;
  });

  standingOn(status: ReadingStatus): LibraryBook[] {
    const books = this.booksOn(status);
    return books.slice(0, books.length - this.pileOn(status).length);
  }

  // Longest at the bottom of the pile.
  pileOn(status: ReadingStatus): LibraryBook[] {
    const pile = this.piles().get(status) ?? [];
    return [...pile].sort((a, b) => spineHeight(a) - spineHeight(b));
  }

  // How far a book in the pile sticks out from the one under it.
  nudge(book: LibraryBook): string {
    return `${(hash(book.id) % 5) * 0.12}em`;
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

  // ---- Taking a book off the shelf (right-click) ----

  lift(event: MouseEvent, book: LibraryBook) {
    event.preventDefault();
    if (this.lifted() || this.openingId() !== null || this.draggingId() !== null) return;
    const el = event.currentTarget as HTMLElement;
    this.lifted.set({ book, el, opening: false });
    this.appRef.tick();
    const box = this.liftBox()?.nativeElement;
    if (!box) return;
    box.querySelector<HTMLElement>('.lift-open')?.focus();
    if (reducedMotion() || typeof box.animate !== 'function') return;
    // The cover comes out of the spine on the shelf and turns to you.
    const cover = box.querySelector<HTMLElement>('.lift-cover')!;
    cover.animate(
      [
        { transform: fromShelf(el, cover), opacity: 0.6 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: LIFT_MS, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    );
    box
      .querySelector('.lift-info')
      ?.animate([{ opacity: 0, transform: 'translateY(0.5rem)' }, { opacity: 1 }], {
        duration: LIFT_MS,
        delay: LIFT_MS * 0.5,
        easing: 'ease-out',
        fill: 'backwards',
      });
  }

  putBack() {
    const l = this.lifted();
    if (!l || this.putting) return;
    const done = () => {
      if (this.lifted() !== l) return;
      this.putting = false;
      this.lifted.set(null);
      l.el.focus({ preventScroll: true });
    };
    const box = this.liftBox()?.nativeElement;
    const cover = box?.querySelector<HTMLElement>('.lift-cover');
    if (!cover || reducedMotion() || typeof cover.animate !== 'function') return done();
    this.putting = true;
    box!.classList.add('leaving');
    box!.previousElementSibling?.classList.add('leaving');
    cover
      .animate([{ transform: 'none' }, { transform: fromShelf(l.el, cover), opacity: 0.4 }], {
        duration: PUT_BACK_MS,
        easing: 'cubic-bezier(0.45, 0, 0.55, 1)',
        fill: 'forwards',
      })
      .finished.then(done, done);
    // In case the animation never runs (a page in the background).
    setTimeout(done, PUT_BACK_MS + 150);
  }

  openLifted() {
    const l = this.lifted();
    if (!l || this.putting) return;
    const go = () =>
      this.router.navigate(['/library/books', l.book.id], { state: { from: 'overview' } });
    if (reducedMotion() || typeof document.startViewTransition !== 'function') {
      go();
      return;
    }
    // The cover flies from here into its place on the book's page.
    this.lifted.set({ ...l, opening: true });
    this.appRef.tick();
    this.transition.expect();
    go();
  }

  onLiftKey(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.putBack();
    } else if (event.key === 'Tab') {
      // Keep Tab between Open and the X.
      const buttons = [...(this.liftBox()?.nativeElement.querySelectorAll('button') ?? [])];
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next = (at + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
      event.preventDefault();
      buttons[next]?.focus();
    }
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
    // A book from the pile stays on its side while it is carried.
    const flat = p.el.closest('.flat')
      ? ' translateY(calc(var(--w) * 0.0625em)) rotate(-90deg)'
      : '';
    p.el.style.transform = `translate(${dx}px, ${dy}px)${flat} rotate(${Math.max(-8, Math.min(8, dx / 30))}deg)`;
    const target = shelfAt(event.clientX, event.clientY, p.el);
    // Along its own shelf it goes to another place there; elsewhere it
    // goes to that shelf.
    this.dropTarget.set(target === p.book.status ? null : target);
    this.insertAt.set(
      target === p.book.status ? this.placeAt(p.book, event.clientX, event.clientY) : null,
    );
  }

  // Where on its own shelf a dragged book would go: before the first book
  // of the row under the pointer whose middle is right of the pointer, or
  // after the row's last book.
  private placeAt(book: LibraryBook, x: number, y: number): InsertAt | null {
    const shelf = this.host.nativeElement.querySelector(`[data-shelf="${book.status}"]`);
    const slots = [...(shelf?.querySelectorAll<HTMLElement>('.slot') ?? [])].filter(
      (s) => Number(s.dataset['id']) !== book.id,
    );
    if (slots.length === 0) return null;
    // The row nearest the pointer, by height.
    const rows = new Map<number, HTMLElement[]>();
    for (const s of slots) {
      const top = Math.round(s.getBoundingClientRect().top);
      rows.set(top, [...(rows.get(top) ?? []), s]);
    }
    const [, row] = [...rows.entries()].reduce((best, entry) => {
      const r = entry[1][0].getBoundingClientRect();
      const b = best[1][0].getBoundingClientRect();
      const d = (rect: DOMRect) => Math.abs(y - (rect.top + rect.height / 2));
      return d(r) < d(b) ? entry : best;
    });
    const next = row.find((s) => {
      const r = s.getBoundingClientRect();
      return r.left + r.width / 2 > x;
    });
    const id = (s: HTMLElement) => Number(s.dataset['id']);
    if (next) return { before: id(next), index: slots.indexOf(next) };
    const last = row[row.length - 1];
    return { after: id(last), index: slots.indexOf(last) + 1 };
  }

  onPointerUp(event: PointerEvent) {
    const p = this.press;
    this.press = null;
    if (!p?.dragging) return;
    this.swallowClick = true;
    // A click follows only when the pointer comes up over the book itself.
    setTimeout(() => (this.swallowClick = false), 0);
    const target = shelfAt(event.clientX, event.clientY, p.el);
    const insert = this.insertAt();
    this.dropTarget.set(null);
    this.insertAt.set(null);

    // Along its own shelf: the new order, unless it is the same.
    let order: number[] | null = null;
    if (target === p.book.status && insert) {
      const others = this.booksOn(target)
        .map((b) => b.id)
        .filter((id) => id !== p.book.id);
      const ids = [...others.slice(0, insert.index), p.book.id, ...others.slice(insert.index)];
      const now = this.booksOn(target).map((b) => b.id);
      if (ids.some((id, i) => id !== now[i])) order = ids;
    }

    if (!target || (target === p.book.status && !order)) {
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
      if (order) this.reordered.emit({ status: target, bookIds: order });
      else this.moved.emit({ book: p.book, status: target });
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

// A transform that puts `cover` (where it rests) over the spine `book` on
// the shelf, turned side-on, the way it was standing.
function fromShelf(book: HTMLElement, cover: HTMLElement): string {
  const a = book.getBoundingClientRect();
  const b = cover.getBoundingClientRect();
  if (!b.width || !b.height) return 'none';
  const dx = a.left + a.width / 2 - (b.left + b.width / 2);
  const dy = a.top + a.height / 2 - (b.top + b.height / 2);
  const scale = a.height / b.height;
  return `translate(${dx}px, ${dy}px) scale(${scale}) perspective(60em) rotateY(-80deg)`;
}

// A small, stable number from an id, for choices that should look random.
function hash(n: number): number {
  return Math.imul(n ^ 0x5bd1e995, 2654435761) >>> 16;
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
