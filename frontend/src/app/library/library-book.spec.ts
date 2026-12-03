import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { LibraryBookPage, backLink } from './library-book';
import { environment } from '../../environments/environment';
import { Confirm } from '../layout/confirm';

describe('LibraryBookPage', () => {
  let http: HttpTestingController;
  const base = environment.apiUrl;

  const book = {
    id: 5,
    openLibraryKey: 'OL1W',
    googleBooksId: null,
    title: 'Mere Christianity',
    authors: 'C.S. Lewis',
    coverId: null,
    coverUrl: null,
    publisher: 'HarperOne',
    description: 'On what Christians have always believed.',
    categories: 'Religion',
    firstPublishYear: 1952,
    pageCount: null,
    status: 'reading',
    rating: null,
    noteCount: 0,
    createdAt: '',
    updatedAt: null,
    finishedAt: null,
  };

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [LibraryBookPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { params: of({ id: '5' }) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function create(served: object = book, keepAuthors = false, similar: object[] = []) {
    const fixture = TestBed.createComponent(LibraryBookPage);
    fixture.detectChanges();
    http.expectOne(`${base}/api/library/books/5`).flush(served);
    http.expectOne(`${base}/api/library/books/5/similar`).flush(similar);
    // About the author: nothing found, unless a test answers it itself.
    if (!keepAuthors) {
      for (const r of http.match((r) => r.url === `${base}/api/library/authors`)) {
        r.flush('', { status: 404, statusText: 'Not Found' });
      }
    }
    http
      .expectOne(
        (r) =>
          r.url === `${base}/api/notes` &&
          r.params.get('libraryBookId') === '5' &&
          r.params.get('workspace') === 'library',
      )
      .flush([]);
    fixture.detectChanges();
    return fixture;
  }

  it('shows the book', () => {
    const fixture = create();
    const el = fixture.nativeElement as HTMLElement;
    const text = (el.textContent ?? '').replace(/\s+/g, ' ');
    const facts = [...el.querySelectorAll('.facts > div')].map((d) =>
      [d.querySelector('dt')?.textContent?.trim(), d.querySelector('dd')?.textContent?.trim()].join(
        ' ',
      ),
    );
    expect(text).toContain('Mere Christianity');
    expect(text).toContain('C.S. Lewis');
    const status = el.querySelector<HTMLButtonElement>('.status-select .select-trigger')!;
    expect(status.textContent?.trim()).toBe('Reading');
    status.click();
    fixture.detectChanges();
    expect(
      [...el.querySelectorAll('.status-select [role=option]')].map((o) => o.textContent?.trim()),
    ).toEqual(['Reading', 'Want to read', 'Finished']);
    expect(facts).toEqual(['Published 1952', 'Publisher HarperOne', 'Category Religion']);
    expect(text).toContain('About this book');
    expect(text).toContain('On what Christians have always believed.');
  });

  it('recommends books like this one, and opens one to add it', () => {
    const fixture = create(book, false, [
      { key: 'gd1', title: 'The Great Divorce', authors: ['C.S. Lewis'], googleBooksId: 'gd1' },
      { key: 'kg1', title: 'Knowing God', authors: ['J.I. Packer'], googleBooksId: 'kg1' },
    ]);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('You might also like');
    const picks = [...el.querySelectorAll<HTMLButtonElement>('.similar .shelf-book')];
    expect(picks.map((b) => b.getAttribute('aria-label'))).toEqual([
      'The Great Divorce by C.S. Lewis',
      'Knowing God by J.I. Packer',
    ]);

    picks[1].click();
    fixture.detectChanges();
    expect(el.querySelector('app-book-sheet')?.textContent).toContain('Knowing God');
  });

  it('leaves out the recommendations when there are none', () => {
    const el = create().nativeElement as HTMLElement;
    expect(el.textContent).not.toContain('You might also like');
  });

  it('lets only a book added by hand be edited', () => {
    const hasEdit = (f: { nativeElement: HTMLElement }) =>
      [...f.nativeElement.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Edit');

    expect(hasEdit(create())).toBe(false);
  });

  it('shows Edit for a book typed in by hand', () => {
    const fixture = create({ ...book, openLibraryKey: null, googleBooksId: null });
    const buttons = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')];
    expect(buttons.some((b) => b.textContent?.trim() === 'Edit')).toBe(true);
  });

  it('shows the author from Wikipedia under the description', () => {
    const fixture = create(book, true);
    const req = http.expectOne((r) => r.url === `${base}/api/library/authors`);
    expect(req.request.params.get('name')).toBe('C.S. Lewis');
    req.flush({
      name: 'C. S. Lewis',
      description: 'British writer and lay theologian',
      bio: 'Clive Staples Lewis was a British writer.',
      photoUrl: 'https://upload.wikimedia.org/lewis.jpg',
      sourceUrl: 'https://en.wikipedia.org/wiki/C._S._Lewis',
      biography: 'Clive Staples Lewis was a British writer.\n\nHe was a friend of Tolkien.',
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const author = el.querySelector('.author')!;
    expect(el.textContent).toContain('About the author');
    expect(author.textContent).toContain('British writer and lay theologian');
    expect(author.querySelector('img')?.getAttribute('src')).toBe(
      'https://upload.wikimedia.org/lewis.jpg',
    );
    expect(author.querySelector('a')?.getAttribute('href')).toBe(
      'https://en.wikipedia.org/wiki/C._S._Lewis',
    );

    // The short biography is behind Read more.
    expect(author.textContent).not.toContain('friend of Tolkien');
    [...author.querySelectorAll('button')]
      .find((b) => b.textContent?.includes('Read more'))!
      .click();
    fixture.detectChanges();
    expect(author.textContent).toContain('He was a friend of Tolkien.');
  });

  it('looks up the description for a book saved without one', () => {
    const fixture = create({ ...book, description: null, publisher: null, categories: null });

    const details = http.expectOne(`${base}/api/library/books/5/details`);
    expect(details.request.method).toBe('POST');
    details.flush(book);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'On what Christians have always believed.',
    );
  });

  it('marks a book finished and rates it, sending the whole update', () => {
    const page = create().componentInstance;

    page.setStatus('finished');
    const status = http.expectOne(`${base}/api/library/books/5`);
    expect(status.request.method).toBe('PUT');
    expect(status.request.body).toEqual({
      title: 'Mere Christianity',
      authors: 'C.S. Lewis',
      status: 'finished',
      rating: null,
    });
    status.flush(null);
    expect(page.book()?.finishedAt).not.toBeNull();

    page.setRating(4);
    const rating = http.expectOne(`${base}/api/library/books/5`);
    expect(rating.request.body).toMatchObject({ status: 'finished', rating: 4 });
    rating.flush(null);
  });

  it('rolls back when saving fails', () => {
    const page = create().componentInstance;

    page.setRating(3);
    http
      .expectOne(`${base}/api/library/books/5`)
      .flush('Rating must be between 1 and 5.', { status: 400, statusText: 'Bad Request' });

    expect(page.book()?.rating).toBeNull();
    expect(page.error()).toBe('Rating must be between 1 and 5.');
  });

  it("opens the book's canvas", () => {
    const page = create().componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    page.openCanvas();
    http.expectOne(`${base}/api/library/books/5/board`).flush({ id: 40, workspace: 'library' });

    expect(navigate).toHaveBeenCalledWith(['/library/boards', '40']);
  });

  it('removes the book after confirmation', async () => {
    const page = create().componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const ask = vi.spyOn(TestBed.inject(Confirm), 'ask').mockResolvedValue(true);

    await page.remove();
    expect(ask).toHaveBeenCalledWith(
      expect.objectContaining({ confirmLabel: 'Remove', danger: true }),
    );
    const req = http.expectOne(`${base}/api/library/books/5`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);

    expect(navigate).toHaveBeenCalledWith(['/library/books']);
  });
});

describe('backLink', () => {
  it('goes back to the overview when the book was opened from there', () => {
    expect(backLink({ from: 'overview' })).toEqual({ link: '/library', label: 'My bookshelf' });
  });

  it('goes back to Books otherwise', () => {
    const books = { link: '/library/books', label: 'Books' };
    expect(backLink(null)).toEqual(books);
    expect(backLink({ navigationId: 3 })).toEqual(books);
    expect(backLink({ from: 'https://example.com' })).toEqual(books);
  });
});
