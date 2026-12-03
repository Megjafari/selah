import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { LibraryBooks } from './library-books';
import { environment } from '../../environments/environment';

describe('LibraryBooks', () => {
  let http: HttpTestingController;
  const base = `${environment.apiUrl}/api/library`;

  const owned = {
    id: 1,
    openLibraryKey: 'OL1W',
    title: 'Mere Christianity',
    authors: 'C.S. Lewis',
    coverId: null,
    status: 'reading',
    rating: 5,
    noteCount: 0,
  };
  const result = (key: string, title: string) => ({
    key,
    title,
    authors: ['Someone'],
    firstPublishYear: 1950,
    coverId: null,
    pageCount: null,
  });

  beforeEach(async () => {
    localStorage.clear();
    vi.useFakeTimers();
    await TestBed.configureTestingModule({
      imports: [LibraryBooks],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  function create() {
    const fixture = TestBed.createComponent(LibraryBooks);
    fixture.detectChanges();
    http.expectOne(`${base}/books`).flush([owned]);
    fixture.detectChanges();
    return fixture;
  }

  it('shows your books with status and filters them', () => {
    const fixture = create();
    const page = fixture.componentInstance;
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Mere Christianity');
    expect(page.count('reading')).toBe(1);

    page.filter.set('finished');
    expect(page.shown()).toEqual([]);
  });

  it('switches between grid and list and remembers the choice', () => {
    const fixture = create();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.book-list')).toBeNull();

    el.querySelector<HTMLButtonElement>('[aria-label="List"]')!.click();
    fixture.detectChanges();

    const row = el.querySelector('.book-list .book-row');
    expect(row?.textContent).toContain('Mere Christianity');
    expect(row?.textContent).toContain('Reading');
    expect(localStorage.getItem('selah.booksView')).toBe('list');

    // A new visit opens in the list.
    expect(TestBed.createComponent(LibraryBooks).componentInstance.view()).toBe('list');
  });

  it('searches after a pause, marks books you own and adds new ones', () => {
    const fixture = create();
    const page = fixture.componentInstance;

    page.onQuery('lewis');
    vi.advanceTimersByTime(249);
    http.expectNone((r) => r.url === `${base}/search`);
    vi.advanceTimersByTime(1);
    const search = http.expectOne((r) => r.url === `${base}/search`);
    expect(search.request.params.get('q')).toBe('lewis');
    search.flush([result('OL1W', 'Mere Christianity'), result('OL2W', 'The Great Divorce')]);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('In your library');

    page.add(page.results()[1]);
    const add = http.expectOne(`${base}/books`);
    expect(add.request.body).toMatchObject({ title: 'The Great Divorce', openLibraryKey: 'OL2W' });
    add.flush({
      ...owned,
      id: 2,
      openLibraryKey: 'OL2W',
      title: 'The Great Divorce',
      status: 'wantToRead',
    });

    expect(page.books().map((b) => b.title)).toEqual(['The Great Divorce', 'Mere Christianity']);

    // Added: Remove takes its place and undoes it.
    fixture.detectChanges();
    const removeButtons = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        '.remove-result',
      ),
    ];
    expect(removeButtons.map((b) => b.textContent?.trim())).toEqual(['Remove', 'Remove']);
    removeButtons[1].click();
    const del = http.expectOne(`${base}/books/2`);
    expect(del.request.method).toBe('DELETE');
    del.flush(null);
    expect(page.books().map((b) => b.title)).toEqual(['Mere Christianity']);
  });

  it('shows what tells editions apart and opens a result to read about it', () => {
    const fixture = create();
    const page = fixture.componentInstance;

    page.onQuery('bobok');
    vi.advanceTimersByTime(250);
    http
      .expectOne((r) => r.url === `${base}/search`)
      .flush([
        {
          ...result('g1', 'Bobok'),
          publisher: 'Penguin UK',
          pageCount: 96,
          categories: ['Fiction', 'Russia'],
          description: 'A man hears the dead talking in a cemetery.',
        },
      ]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const text = (el.textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toContain('Penguin UK · 96 pages · Fiction');
    expect(text).toContain('A man hears the dead talking in a cemetery.');

    el.querySelector<HTMLButtonElement>('.result-open')!.click();
    fixture.detectChanges();
    expect(el.querySelector('app-book-sheet')?.textContent).toContain('Bobok');
  });

  it('does not search for fewer than 2 characters', () => {
    const page = create().componentInstance;
    page.onQuery('a');
    vi.advanceTimersByTime(1000);
    http.expectNone((r) => r.url === `${base}/search`);
  });

  it('explains when search is rate limited', () => {
    const page = create().componentInstance;
    page.onQuery('lewis');
    vi.advanceTimersByTime(250);
    http
      .expectOne((r) => r.url === `${base}/search`)
      .flush('', { status: 429, statusText: 'Too Many Requests' });

    expect(page.searchError()).toContain('Too many searches');
  });

  it('shows cached books at once, then the server copy', () => {
    localStorage.setItem(
      'selah.libraryBooks',
      JSON.stringify([{ ...owned, title: 'Cached title' }]),
    );
    const fixture = TestBed.createComponent(LibraryBooks);
    fixture.detectChanges();
    const page = fixture.componentInstance;

    expect(page.loading()).toBe(false);
    expect(page.books()[0].title).toBe('Cached title');

    http.expectOne(`${base}/books`).flush([owned]);
    expect(page.books()[0].title).toBe('Mere Christianity');
    expect(JSON.parse(localStorage.getItem('selah.libraryBooks')!)[0].title).toBe(
      'Mere Christianity',
    );
  });

  it('answers a repeated search from memory and drops a stale one', () => {
    const page = create().componentInstance;

    page.onQuery('lewis');
    vi.advanceTimersByTime(250);
    const first = http.expectOne(
      (r) => r.url === `${base}/search` && r.params.get('q') === 'lewis',
    );

    page.onQuery('tolkien');
    vi.advanceTimersByTime(250);
    expect(first.cancelled).toBe(true);
    http.expectOne((r) => r.params.get('q') === 'tolkien').flush([result('OL9W', 'The Hobbit')]);

    page.onQuery('lewis');
    vi.advanceTimersByTime(250);
    http
      .expectOne((r) => r.params.get('q') === 'lewis')
      .flush([result('OL1W', 'Mere Christianity')]);

    page.onQuery('tolkien');
    vi.advanceTimersByTime(250);
    http.expectNone((r) => r.url === `${base}/search`);
    expect(page.results().map((r) => r.title)).toEqual(['The Hobbit']);
  });
});
