import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { Confirm } from '../layout/confirm';
import { Highlight, Highlights } from './highlights';

const highlight = (
  id: number,
  color: string,
  book: string,
  chapter: number,
  from: number,
  to: number,
  createdAt: string,
) => ({ id, color, book, chapter, startVerse: from, endVerse: to, createdAt }) as Highlight;

describe('Highlights', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Highlights],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  function create(highlights: Highlight[]) {
    const fixture = TestBed.createComponent(Highlights);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/api/highlights')).flush(highlights);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const refs = () => [...root.querySelectorAll('.ref')].map((r) => r.textContent!.trim());
    return { fixture, root, refs };
  }

  const all = [
    highlight(1, 'green', 'PSA', 23, 1, 2, '2026-01-01'),
    highlight(2, 'yellow', 'JHN', 3, 16, 16, '2026-03-01'),
    highlight(3, 'blue', 'GEN', 1, 1, 1, '2026-02-01'),
  ];

  it('lists every highlight with its verse text, newest first', () => {
    const { fixture, root, refs } = create(all);

    expect(root.textContent).toContain('3 highlights in 3 books');
    expect(refs()).toEqual(['John 3:16', 'Genesis 1:1', 'Psalms 23:1–2']);

    http
      .expectOne((r) => r.url.includes('/api/bible/PSA/23'))
      .flush({
        verses: [
          { verse: 1, text: 'The LORD is my shepherd;' },
          { verse: 2, text: 'He maketh me to lie down.' },
          { verse: 3, text: 'He restoreth my soul.' },
        ],
      });
    http
      .expectOne((r) => r.url.includes('/api/bible/JHN/3'))
      .flush('', {
        status: 502,
        statusText: 'Bad Gateway',
      });
    fixture.detectChanges();

    const psalm = root.querySelector('[data-id="1"] .verse')!.textContent!;
    expect(psalm).toContain('The LORD is my shepherd;');
    expect(psalm).toContain('He maketh me to lie down.');
    expect(psalm).not.toContain('He restoreth');
    // Without its text a highlight still shows its reference.
    expect(root.querySelector('[data-id="2"] .verse')).toBeNull();
    expect(root.querySelector('[data-id="2"] .ref')!.getAttribute('href')).toBe(
      '/reader/JHN/3?verse=16',
    );
  });

  it('filters by colour and groups by book in Bible order', () => {
    const { fixture, root, refs } = create(all);

    (root.querySelector('[data-color="green"]') as HTMLElement).click();
    fixture.detectChanges();
    expect(refs()).toEqual(['Psalms 23:1–2']);

    (root.querySelector('[data-color="green"]') as HTMLElement).click();
    [...root.querySelectorAll<HTMLElement>('.segmented button')][1].click();
    fixture.detectChanges();
    expect(refs()).toEqual(['Genesis 1:1', 'Psalms 23:1–2', 'John 3:16']);
    expect([...root.querySelectorAll('.book-title')].map((t) => t.textContent)).toEqual([
      'Genesis',
      'Psalms',
      'John',
    ]);
    expect(localStorage.getItem('highlightsOrder')).toBe('bible');
  });

  it('removes a highlight after asking', async () => {
    const { fixture, refs, root } = create(all);
    vi.spyOn(TestBed.inject(Confirm), 'ask').mockResolvedValue(true);

    (root.querySelector('[data-id="3"] .remove') as HTMLElement).click();
    await Promise.resolve();
    http.expectOne((r) => r.method === 'DELETE' && r.url.endsWith('/api/highlights/3')).flush(null);
    fixture.detectChanges();

    expect(refs()).toEqual(['John 3:16', 'Psalms 23:1–2']);
  });

  it('explains how to highlight when there are none', () => {
    const { root } = create([]);
    expect(root.querySelector('app-empty-state')!.textContent).toContain('No highlights yet');
  });
});
