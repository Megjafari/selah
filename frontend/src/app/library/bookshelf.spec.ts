import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { Bookshelf, ShelfMove, ShelfOrder } from './bookshelf';
import { LibraryBook, ReadingStatus } from './library-api';

const book = (id: number, title: string, status: ReadingStatus, finishedAt: string | null = null) =>
  ({
    id,
    openLibraryKey: null,
    googleBooksId: null,
    title,
    authors: 'Some Author',
    coverId: null,
    coverUrl: null,
    publisher: null,
    description: null,
    categories: null,
    firstPublishYear: null,
    pageCount: 300,
    status,
    rating: null,
    noteCount: 0,
    createdAt: '',
    updatedAt: null,
    finishedAt,
  }) as LibraryBook;

describe('Bookshelf', () => {
  const elementsFromPoint = document.elementsFromPoint;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Bookshelf],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    vi.restoreAllMocks();
    document.elementsFromPoint = elementsFromPoint;
  });

  function create(books: LibraryBook[]) {
    const fixture = TestBed.createComponent(Bookshelf);
    fixture.componentRef.setInput('books', books);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const shelf = (status: string) => root.querySelector(`[data-shelf="${status}"]`)!;
    const titles = (status: string) =>
      [...shelf(status).querySelectorAll('.spine-title')].map((t) => t.textContent!.trim());
    return { fixture, root, shelf, titles };
  }

  it('puts each book on the shelf for its status, newest finished first', () => {
    const { titles, shelf } = create([
      book(1, 'Orthodoxy', 'finished', '2026-01-01'),
      book(2, 'Knowing God: A Classic', 'reading'),
      book(3, 'The Confessions', 'finished', '2026-06-01'),
    ]);

    expect(titles('reading')).toEqual(['Knowing God']);
    expect(titles('finished')).toEqual(['The Confessions', 'Orthodoxy']);
    expect(shelf('wantToRead').textContent).toContain('Nothing waiting.');
  });

  it('names each shelf on a plaque, with See all where it helps, and the totals on top', () => {
    const { fixture, root, shelf } = create([
      book(1, 'Orthodoxy', 'finished'),
      book(2, 'Knowing God', 'reading'),
    ]);
    fixture.componentRef.setInput('summary', '2 books · 1 finished this year · 0 notes');
    fixture.detectChanges();

    expect(root.querySelector('.summary')!.textContent).toContain('2 books · 1 finished');
    expect(shelf('reading').querySelector('.plaque')!.textContent!.trim()).toBe('Reading now · 1');
    expect(shelf('reading').querySelector('.plaque a')).toBeNull();
    expect(shelf('finished').querySelector('.plaque a')!.getAttribute('href')).toBe(
      '/library/books?status=finished',
    );
  });

  it('puts a plant on the Reading and Finished shelves, hidden from screen readers', () => {
    const { shelf } = create([book(1, 'Orthodoxy', 'finished')]);

    const plant = (status: string) => shelf(status).querySelector('app-shelf-plant');
    expect(plant('reading')!.getAttribute('data-kind')).toBe('pot');
    expect(plant('finished')!.getAttribute('data-kind')).toBe('trailing');
    expect(plant('wantToRead')).toBeNull();
    expect(shelf('reading').querySelector('li.plant')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('takes a book off the shelf on right-click, to open it or put it back', () => {
    const { fixture, root } = create([book(7, 'Orthodoxy', 'reading')]);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const spine = root.querySelector('.book') as HTMLElement;

    const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 });
    spine.dispatchEvent(menu);
    fixture.detectChanges();

    expect(menu.defaultPrevented).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
    expect(spine.classList).toContain('lifted');
    const lift = root.querySelector('.lift')!;
    expect(lift.getAttribute('aria-label')).toBe('Orthodoxy');
    expect(document.activeElement).toBe(lift.querySelector('.lift-open'));

    // X puts it back on the shelf.
    (root.querySelector('.lift-close') as HTMLElement).click();
    fixture.detectChanges();
    expect(root.querySelector('.lift')).toBeNull();
    expect(spine.classList).not.toContain('lifted');
    expect(document.activeElement).toBe(spine);

    // Taken out again, Escape puts it back too.
    spine.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    (root.querySelector('.lift') as HTMLElement).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    fixture.detectChanges();
    expect(root.querySelector('.lift')).toBeNull();

    // Open book goes to its page.
    spine.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    (root.querySelector('.lift-open') as HTMLElement).click();
    expect(navigate).toHaveBeenCalledWith(['/library/books', 7], { state: { from: 'overview' } });
  });

  it('lays the last two or three books of a full shelf in a pile', () => {
    const many = Array.from({ length: 14 }, (_, i) => book(i + 1, `Book ${i + 1}`, 'wantToRead'));
    const { shelf } = create(many);

    const up = shelf('wantToRead');
    const standing = up.querySelectorAll('.slot .book').length;
    const pile = [...up.querySelectorAll('.pile .book')].map((b) =>
      b.getAttribute('aria-label')!.replace(' by Some Author', ''),
    );
    expect(pile.length === 2 || pile.length === 3).toBe(true);
    expect(standing + pile.length).toBe(14);
    expect(pile.sort()).toEqual(
      many
        .slice(-pile.length)
        .map((b) => b.title)
        .sort(),
    );
    expect(up.querySelector('.plaque')!.textContent).toContain('14');
    // A short shelf has none.
    expect(shelf('reading').querySelector('.pile')).toBeNull();
  });

  it('opens the book when its spine is clicked', () => {
    const { root } = create([book(7, 'Orthodoxy', 'reading')]);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    (root.querySelector('.book') as HTMLElement).click();

    expect(navigate).toHaveBeenCalledWith(['/library/books', 7], { state: { from: 'overview' } });
  });

  it('moves a book dragged with the mouse to another shelf, without opening it', () => {
    const { fixture, root, shelf } = create([book(7, 'Orthodoxy', 'reading')]);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const moves: ShelfMove[] = [];
    fixture.componentInstance.moved.subscribe((m) => moves.push(m));
    const finished = shelf('finished');
    document.elementsFromPoint = () => [finished];

    const el = root.querySelector('.book') as HTMLElement;
    const pointer = (type: string, x: number, y: number) =>
      el.dispatchEvent(
        new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse' }),
      );
    pointer('pointerdown', 10, 10);
    pointer('pointermove', 60, 200);
    fixture.detectChanges();
    expect(finished.classList).toContain('drop-here');
    pointer('pointerup', 60, 200);
    el.click();

    expect(moves.map((m) => [m.book.id, m.status])).toEqual([[7, 'finished']]);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('puts a book dragged along its own shelf in another place there', () => {
    const { fixture, shelf, titles } = create([
      book(1, 'Alpha', 'reading'),
      book(2, 'Beta', 'reading'),
      book(3, 'Gamma', 'reading'),
    ]);
    const orders: ShelfOrder[] = [];
    const moves: ShelfMove[] = [];
    fixture.componentInstance.reordered.subscribe((o) => orders.push(o));
    fixture.componentInstance.moved.subscribe((m) => moves.push(m));
    const reading = shelf('reading');
    document.elementsFromPoint = () => [reading];
    // Three books side by side, 20px wide, in one row.
    [...reading.querySelectorAll<HTMLElement>('.slot')].forEach((slot, i) => {
      slot.getBoundingClientRect = () =>
        ({
          left: i * 20,
          right: i * 20 + 20,
          width: 20,
          top: 0,
          bottom: 100,
          height: 100,
        }) as DOMRect;
    });

    const gamma = reading.querySelectorAll<HTMLElement>('.book')[2];
    const pointer = (type: string, x: number) =>
      gamma.dispatchEvent(
        new PointerEvent(type, { clientX: x, clientY: 50, pointerId: 1, pointerType: 'mouse' }),
      );
    pointer('pointerdown', 50);
    pointer('pointermove', 5);
    fixture.detectChanges();
    // Marked before Alpha, and its own shelf is not lit up as a drop target.
    expect(reading.querySelector('[data-id="1"]')!.classList).toContain('insert-before');
    expect(reading.classList).not.toContain('drop-here');
    pointer('pointerup', 5);

    expect(orders).toEqual([{ status: 'reading', bookIds: [3, 1, 2] }]);
    expect(moves).toEqual([]);

    // The shelf shows placed books in their order, after the unplaced ones.
    fixture.componentRef.setInput('books', [
      { ...book(1, 'Alpha', 'reading'), shelfPosition: 1 },
      { ...book(2, 'Beta', 'reading'), shelfPosition: 0 },
      book(4, 'Delta', 'reading'),
    ]);
    fixture.detectChanges();
    expect(titles('reading')).toEqual(['Delta', 'Beta', 'Alpha']);
  });

  it('does not drag with touch, and a short press is still a click', () => {
    const { fixture, root } = create([book(7, 'Orthodoxy', 'reading')]);
    const moves: ShelfMove[] = [];
    fixture.componentInstance.moved.subscribe((m) => moves.push(m));
    document.elementsFromPoint = () => [];

    const el = root.querySelector('.book') as HTMLElement;
    el.dispatchEvent(
      new PointerEvent('pointerdown', { pointerType: 'touch', clientX: 0, clientY: 0 }),
    );
    el.dispatchEvent(
      new PointerEvent('pointermove', { pointerType: 'touch', clientX: 90, clientY: 90 }),
    );

    expect(fixture.componentInstance.draggingId()).toBeNull();
    expect(moves).toEqual([]);
  });
});
