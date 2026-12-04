import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { Home } from './home';

describe('Home', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  function create() {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  const answer = (path: string, body: object) =>
    http.match((r) => r.url.includes(path)).forEach((r) => r.flush(body));

  it('should create', () => {
    const { fixture } = create();
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('offers to start reading when nothing has been read', () => {
    const { root } = create();
    const card = root.querySelector('.continue')!;
    expect(card.textContent).toContain('Start reading');
    expect(card.getAttribute('href')).toBe('/reader');
  });

  it('continues where you left off, with the book name', () => {
    localStorage.setItem('lastRead', JSON.stringify({ book: 'JHN', chapter: 3 }));
    const { fixture, root } = create();
    answer('/api/bible/books', [{ id: 'JHN', name: 'John', testament: 'NT' }]);
    fixture.detectChanges();

    const card = root.querySelector('.continue')!;
    expect(card.textContent).toContain('Continue reading');
    expect(card.querySelector('.continue-title')!.textContent!.trim()).toBe('John 3');
    expect(card.getAttribute('href')).toBe('/reader/JHN/3');
  });

  it('lists the newest highlights and notes, linking to the verse', () => {
    const { fixture, root } = create();
    answer('/api/bible/books', [
      { id: 'JHN', name: 'John', testament: 'NT' },
      { id: 'PSA', name: 'Psalms', testament: 'OT' },
    ]);
    answer('/api/highlights', [
      {
        id: 1,
        color: 'green',
        book: 'PSA',
        chapter: 23,
        startVerse: 1,
        endVerse: 4,
        createdAt: '2026-01-01',
      },
      {
        id: 2,
        color: 'yellow',
        book: 'JHN',
        chapter: 3,
        startVerse: 16,
        endVerse: 16,
        createdAt: '2026-02-01',
      },
    ]);
    answer('/api/notes', [
      {
        id: 5,
        content: 'Love comes first.',
        book: 'JHN',
        chapter: 3,
        startVerse: 16,
        endVerse: 16,
      },
      {
        id: 6,
        content: 'A loose thought.',
        book: null,
        chapter: null,
        startVerse: null,
        endVerse: null,
      },
    ]);
    fixture.detectChanges();

    const highlights = [...root.querySelectorAll('[data-recent="highlights"] .row mark')];
    expect(highlights.map((h) => h.textContent!.trim())).toEqual(['John 3:16', 'Psalms 23:1–4']);
    expect(highlights[0].closest('a')!.getAttribute('href')).toBe('/reader/JHN/3?verse=16');

    const notes = [...root.querySelectorAll('[data-recent="notes"] .row')];
    expect(notes[0].textContent).toContain('John 3:16');
    expect(notes[0].textContent).toContain('Love comes first.');
    expect(notes[1].getAttribute('href')).toBe('/notes');
  });
});
