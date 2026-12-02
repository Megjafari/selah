import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { Location } from '@angular/common';
import { LibraryBrowse } from './library-browse';
import { environment } from '../../environments/environment';

describe('LibraryBrowse', () => {
  let http: HttpTestingController;
  let params: BehaviorSubject<Record<string, string>>;
  const base = `${environment.apiUrl}/api/library`;
  const all = [
    { id: 'theology', label: 'Theology', group: 'Faith' },
    { id: 'classics', label: 'Classics', group: 'General' },
  ];
  const book = (id: string, title: string, publisher: string, year: number) => ({
    key: id,
    googleBooksId: id,
    title,
    authors: ['Someone'],
    firstPublishYear: year,
    coverId: null,
    coverUrl: null,
    pageCount: null,
    publisher,
  });

  beforeEach(async () => {
    localStorage.clear();
    params = new BehaviorSubject<Record<string, string>>({ category: 'classics' });
    await TestBed.configureTestingModule({
      imports: [LibraryBrowse],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParams: params } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function create() {
    const fixture = TestBed.createComponent(LibraryBrowse);
    fixture.detectChanges();
    http.expectOne(`${base}/books`).flush([]);
    http.expectOne(`${base}/discover/categories`).flush({ all, chosen: [] });
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  const pageRequest = (category: string) =>
    http.expectOne((r) => r.url === `${base}/discover/${category}/all`);

  it('loads the category from the URL and pages on with Load more', () => {
    const { fixture, el } = create();
    const first = pageRequest('classics');
    expect(first.request.params.get('page')).toBe('0');
    first.flush({ books: [book('a1', 'Dracula', 'Penguin', 2003)], hasMore: true });
    fixture.detectChanges();

    expect(el.textContent).toContain('Dracula');
    const more = [...el.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Load more'),
    )!;
    more.click();
    const second = pageRequest('classics');
    expect(second.request.params.get('page')).toBe('1');
    second.flush({ books: [book('b1', 'Emma', 'Oxford', 1815)], hasMore: false });
    fixture.detectChanges();

    expect(el.textContent).toContain('Emma');
    expect(el.textContent).not.toContain('Load more');
    expect([...el.querySelectorAll('datalist option')].map((o) => o.getAttribute('value'))).toEqual(
      ['Oxford', 'Penguin'],
    );
  });

  it('sends the filters from the URL and puts changes back in it', () => {
    params.next({
      category: 'theology',
      publisher: 'Penguin',
      from: '1900',
      to: '2000',
      sort: 'newest',
    });
    const { fixture } = create();
    const req = pageRequest('theology');
    expect(req.request.params.get('publisher')).toBe('Penguin');
    expect(req.request.params.get('from')).toBe('1900');
    expect(req.request.params.get('to')).toBe('2000');
    expect(req.request.params.get('sort')).toBe('newest');
    req.flush({ books: [], hasMore: false });

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.clearFilters();
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { category: 'theology', publisher: null, from: null, to: null, sort: null },
        replaceUrl: true,
      }),
    );
  });

  it('has no Back button when opened from the menu', () => {
    const { fixture, el } = create();
    pageRequest('classics').flush({ books: [], hasMore: false });
    fixture.detectChanges();

    expect(el.querySelector('.back-btn')).toBeNull();
  });

  it('offers a way back to Discover when opened through View all', () => {
    history.replaceState({ fromDiscover: true }, '');
    const { fixture, el } = create();
    pageRequest('classics').flush({ books: [], hasMore: false });
    fixture.detectChanges();
    const back = vi.spyOn(TestBed.inject(Location), 'back').mockImplementation(() => {});

    const button = el.querySelector<HTMLButtonElement>('.back-btn')!;
    expect(button.textContent).toContain('Discover');
    button.click();

    expect(back).toHaveBeenCalled();
    history.replaceState(null, '');
  });

  it('looks a few pages further when a year filter leaves few books', () => {
    params.next({ category: 'classics', from: '1500', to: '1900' });
    const { fixture, el } = create();
    pageRequest('classics').flush({ books: [book('a1', 'Emma', 'Oxford', 1815)], hasMore: true });
    const next = pageRequest('classics');
    expect(next.request.params.get('page')).toBe('1');
    next.flush({ books: [book('b1', 'Dracula', 'Penguin', 1897)], hasMore: false });
    fixture.detectChanges();

    expect(el.textContent).toContain('Emma');
    expect(el.textContent).toContain('Dracula');
  });

  it('keeps the books shown, dimmed, until a new category has loaded', () => {
    const { fixture, el } = create();
    pageRequest('classics').flush({
      books: [book('a1', 'Dracula', 'Penguin', 2003)],
      hasMore: false,
    });
    fixture.detectChanges();

    params.next({ category: 'theology' });
    fixture.detectChanges();
    expect(el.textContent).toContain('Dracula');
    expect(el.querySelector('.book-grid.stale')).not.toBeNull();

    pageRequest('theology').flush({
      books: [book('t1', 'Knowing God', 'IVP', 1973)],
      hasMore: false,
    });
    fixture.detectChanges();
    expect(el.textContent).toContain('Knowing God');
    expect(el.textContent).not.toContain('Dracula');
    expect(el.querySelector('.book-grid.stale')).toBeNull();
  });
});
