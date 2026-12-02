import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Params, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, map } from 'rxjs';
import { LibraryDiscover } from './library-discover';
import { environment } from '../../environments/environment';

describe('LibraryDiscover', () => {
  let http: HttpTestingController;
  const base = `${environment.apiUrl}/api/library`;
  const all = [
    { id: 'theology', label: 'Theology', group: 'Faith' },
    { id: 'prayer', label: 'Prayer', group: 'Faith' },
    { id: 'classics', label: 'Classics', group: 'General' },
  ];
  const book = {
    key: 'g1',
    googleBooksId: 'g1abcdefgh',
    title: 'Knowing God',
    authors: ['J.I. Packer'],
    firstPublishYear: 1973,
    coverId: null,
    coverUrl: 'https://books.google.com/books/content?id=g1',
    pageCount: 286,
    publisher: 'IVP',
    description: 'A classic on the character of God.',
    categories: ['Religion'],
  };

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [LibraryDiscover],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function create(chosen: string[]) {
    const fixture = TestBed.createComponent(LibraryDiscover);
    fixture.detectChanges();
    http.expectOne(`${base}/books`).flush([]);
    http.expectOne(`${base}/discover/categories`).flush({ all, chosen });
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('asks for categories when none are chosen yet', () => {
    const { el } = create([]);
    expect(el.textContent).toContain('What do you like to read?');
    expect(el.querySelectorAll('.chip').length).toBe(3);
  });

  it('saves the chosen categories and loads a row for each', () => {
    const { fixture, el } = create([]);
    const chips = el.querySelectorAll<HTMLButtonElement>('.chip');
    chips[0].click();
    chips[2].click();
    fixture.detectChanges();
    const save = [...el.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.textContent?.trim() === 'Save',
    )!;
    save.click();

    const put = http.expectOne(`${base}/discover/categories`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ ids: ['theology', 'classics'] });
    put.flush({ all, chosen: ['theology', 'classics'] });

    http.expectOne(`${base}/discover/theology`).flush([book]);
    http.expectOne(`${base}/discover/classics`).flush([]);
    fixture.detectChanges();

    expect(el.querySelector('h2#row-theology')?.textContent).toContain('Theology');
    expect(el.textContent).toContain('Knowing God');
    expect(el.textContent).toContain('Nothing new here for you right now.');
  });

  it('shows a book and adds it as want to read', () => {
    const { fixture, el } = create(['theology']);
    http.expectOne(`${base}/discover/theology`).flush([book]);
    fixture.detectChanges();

    el.querySelector<HTMLButtonElement>('.shelf-book')!.click();
    fixture.detectChanges();
    expect(el.querySelector('[role="dialog"]')?.textContent).toContain(
      'A classic on the character of God.',
    );

    const add = [...el.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((b) =>
      b.textContent?.includes('Want to read'),
    )!;
    add.click();
    const post = http.expectOne(`${base}/books`);
    expect(post.request.body).toMatchObject({
      googleBooksId: 'g1abcdefgh',
      publisher: 'IVP',
      status: 'wantToRead',
    });
    post.flush({ id: 9, googleBooksId: 'g1abcdefgh', openLibraryKey: null, title: 'Knowing God' });
    fixture.detectChanges();

    expect(el.querySelector('[role="dialog"]')?.textContent).toContain('Open in your library');
  });
});

describe('LibraryDiscover with a category in the URL', () => {
  let http: HttpTestingController;
  const base = `${environment.apiUrl}/api/library`;
  const all = [
    { id: 'theology', label: 'Theology', group: 'Faith' },
    { id: 'prayer', label: 'Prayer', group: 'Faith' },
  ];
  const book = {
    key: 'g1',
    googleBooksId: 'g1abcdefgh',
    title: 'Knowing God',
    authors: ['J.I. Packer'],
    firstPublishYear: 1973,
    coverId: null,
    coverUrl: null,
    pageCount: null,
    publisher: 'IVP',
  };

  beforeEach(async () => {
    const params = new BehaviorSubject<Params>({ category: 'theology' });
    await TestBed.configureTestingModule({
      imports: [LibraryDiscover],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParams: params,
            queryParamMap: params.pipe(map(convertToParamMap)),
            snapshot: { queryParamMap: convertToParamMap(params.value) },
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('shows Browse for that category instead of the rows', () => {
    const fixture = TestBed.createComponent(LibraryDiscover);
    fixture.detectChanges();
    for (const r of http.match(`${base}/books`)) r.flush([]);
    for (const r of http.match(`${base}/discover/categories`)) r.flush({ all, chosen: ['prayer'] });
    http
      .expectOne((r) => r.url === `${base}/discover/theology/all`)
      .flush({ books: [book], hasMore: false });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-library-browse')).not.toBeNull();
    expect(el.textContent).toContain('Knowing God');
    // No rows are loaded while browsing.
    http.expectNone(`${base}/discover/prayer`);
    const links = [...el.querySelectorAll<HTMLAnchorElement>('.mode-switch a')];
    expect(links.map((a) => a.textContent?.trim())).toEqual(['For you', 'Browse']);
    expect(links[1].getAttribute('aria-current')).toBe('page');
  });
});
