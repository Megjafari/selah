import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Component } from '@angular/core';
import { Search, markMatches, snippet } from './search';

@Component({ template: '' })
class Blank {}

describe('markMatches', () => {
  it('marks every match, ignoring case', () => {
    expect(markMatches('Grace upon grace', 'grace')).toEqual([
      { text: 'Grace', match: true },
      { text: ' upon ', match: false },
      { text: 'grace', match: true },
    ]);
  });

  it('leaves text alone without a query', () => {
    expect(markMatches('Grace', '  ')).toEqual([{ text: 'Grace', match: false }]);
  });
});

describe('snippet', () => {
  it('keeps short text whole', () => {
    expect(snippet('  God so\n loved ', 'god')).toBe('God so loved');
  });

  it('cuts long text around the match', () => {
    const text = `${'a '.repeat(200)}grace${' b'.repeat(200)}`;
    const cut = snippet(text, 'grace', 60);
    expect(cut).toContain('grace');
    expect(cut.startsWith('…')).toBe(true);
    expect(cut.endsWith('…')).toBe(true);
    expect(cut.length).toBeLessThanOrEqual(62);
  });
});

describe('Search', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    vi.useFakeTimers();
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'search', component: Search },
          { path: '**', component: Blank },
        ]),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  async function open(url = '/search') {
    const harness = await RouterTestingHarness.create(url);
    http
      .expectOne((r) => r.url.endsWith('/books'))
      .flush([{ id: 7, title: 'Mere Christianity', authors: 'C. S. Lewis', status: 'reading' }]);
    http
      .expectOne((r) => r.url.endsWith('/api/boards'))
      .flush([
        { id: 18, name: 'JHN', kind: 'book', book: 'JHN', workspace: 'bible', noteCount: 3 },
        { id: 19, name: 'Sermon on grace', kind: 'free', workspace: 'shared', noteCount: 1 },
      ]);
    harness.detectChanges();
    const root = harness.routeNativeElement as HTMLElement;
    const input = root.querySelector('input') as HTMLInputElement;
    const type = (value: string) => {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      harness.detectChanges();
    };
    return { harness, root, input, type };
  }

  function answerNotes(q: string, notes: object[]) {
    vi.advanceTimersByTime(250);
    const req = http.expectOne((r) => r.url.endsWith('/api/notes'));
    expect(req.request.params.get('q')).toBe(q);
    req.flush(notes);
  }

  it('searches notes after a pause and marks the matches', async () => {
    const { harness, root, type } = await open();
    type('grace');
    http.expectNone((r) => r.url.endsWith('/api/notes'));
    answerNotes('grace', [
      {
        id: 30,
        workspace: 'library',
        kind: 'quote',
        content: 'Grace is not opposed to effort.',
        libraryBookId: 7,
        libraryBookTitle: 'Mere Christianity',
        boards: [],
      },
    ]);
    harness.detectChanges();

    expect(root.textContent).toContain('Mere Christianity');
    expect([...root.querySelectorAll('mark')].map((m) => m.textContent)).toContain('Grace');
    expect(root.textContent!.replace(/\s+/g, ' ')).toContain('Sermon on grace');
  });

  it('names Bible book canvases after the book', async () => {
    const { harness, root, type } = await open();
    type('john');
    answerNotes('john', []);
    harness.detectChanges();

    const canvases = root.querySelector('[aria-labelledby="boards-title"]')!;
    expect(canvases.textContent).toContain('John');
    expect(canvases.textContent).not.toContain('JHN');
  });

  it('opens the passage on Enter and remembers the search', async () => {
    const { harness, root, type } = await open();
    type('1 cor 13:4');
    expect(root.querySelector('.passage')!.textContent).toContain('1 Corinthians 13:4');

    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    await vi.advanceTimersByTimeAsync(0);

    expect(TestBed.inject(Router).url).toBe('/reader/1CO/13?verse=4');
    expect(JSON.parse(localStorage.getItem('selah.recentSearches')!)).toEqual(['1 cor 13:4']);
  });

  it('starts from the address and follows it', async () => {
    const { harness, input } = await open('/search?q=psalm');
    expect(input.value).toBe('psalm');
    answerNotes('psalm', []);

    await harness.navigateByUrl('/search?q=grace');
    expect(input.value).toBe('grace');
    answerNotes('grace', []);
  });

  it('says when notes could not be searched instead of nothing matched', async () => {
    const { harness, root, type } = await open();
    type('zzz');
    vi.advanceTimersByTime(250);
    http
      .expectOne((r) => r.url.endsWith('/api/notes'))
      .flush('down', { status: 500, statusText: 'Server Error' });
    harness.detectChanges();

    expect(root.textContent).toContain('Could not search your notes');
    expect(root.textContent).not.toContain('Nothing matches');
  });
});
