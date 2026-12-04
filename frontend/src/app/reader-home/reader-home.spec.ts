import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ReaderHome } from './reader-home';
import { BOOKS } from '../bible/canon';

describe('ReaderHome', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [ReaderHome],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function create(progress: { book: string; chapter: number }[]) {
    const fixture = TestBed.createComponent(ReaderHome);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/api/readingprogress')).flush(progress);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('has all 66 books and 1189 chapters, like the backend', () => {
    expect(BOOKS.length).toBe(66);
    expect(BOOKS.reduce((sum, b) => sum + b.chapters, 0)).toBe(1189);
    expect(BOOKS.filter((b) => b.testament === 'OT').length).toBe(39);
  });

  it('shows every book by section, without waiting for API.Bible', () => {
    const root = create([]);

    expect(root.querySelectorAll('.volume').length).toBe(66);
    const law = root.querySelector('[data-section="law"]')!;
    expect(law.querySelector('h3')!.textContent).toContain('Law');
    expect([...law.querySelectorAll('.volume-name')].map((n) => n.textContent!.trim())).toEqual([
      'Genesis',
      'Exodus',
      'Leviticus',
      'Numbers',
      'Deuteronomy',
    ]);
    expect(root.querySelector('[data-book="GEN"]')!.getAttribute('href')).toBe('/reader/GEN');
  });

  it('shows how far each book is read, and the finished ones', () => {
    const root = create([
      { book: 'JHN', chapter: 1 },
      { book: 'JHN', chapter: 2 },
      { book: 'JUD', chapter: 1 },
    ]);

    const john = root.querySelector('[data-book="JHN"]')!;
    expect(john.getAttribute('aria-label')).toBe('John, 2 of 21 chapters read');
    expect(john.querySelector('.volume-count')!.textContent!.trim()).toBe('2 / 21');

    const jude = root.querySelector('[data-book="JUD"]')!;
    expect(jude.classList).toContain('finished');
    expect(jude.getAttribute('aria-label')).toBe('Jude, finished');

    expect(root.textContent).toContain('1 of 66 books finished · 3 of 1189 chapters read');
    expect(root.querySelector('[data-testament="NT"]')!.textContent).toContain('1 / 27 books');
  });

  it('continues where you left off and marks that book', () => {
    localStorage.setItem('lastRead', JSON.stringify({ book: 'JHN', chapter: 3 }));
    const root = create([]);

    const card = root.querySelector('.continue')!;
    expect(card.textContent).toContain('John 3');
    expect(card.getAttribute('href')).toBe('/reader/JHN/3');
    expect(root.querySelector('[data-book="JHN"] .ribbon')).not.toBeNull();
    expect(root.querySelectorAll('.ribbon').length).toBe(1);
  });
});
