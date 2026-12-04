import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { Reader, highlightColor } from './reader';

describe('Reader', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Reader],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
  });

  function createAt(chapter: number, total: number) {
    const fixture = TestBed.createComponent(Reader);
    const reader = fixture.componentInstance;
    reader.chapter.set({
      reference: `John ${chapter}`,
      book: 'JHN',
      chapter,
      translation: 'kjv',
      copyright: '',
      verses: [{ verse: 1, text: 'In the beginning' }],
    } as never);
    reader.totalChapters.set(total);
    fixture.detectChanges();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    return { fixture, reader, navigate };
  }

  const press = (key: string, target: EventTarget = document.body) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

  it('should create', () => {
    const fixture = TestBed.createComponent(Reader);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('shows side buttons for the chapters before and after', () => {
    const { fixture, navigate } = createAt(3, 21);
    const el = fixture.nativeElement as HTMLElement;

    const prev = el.querySelector<HTMLButtonElement>('.chapter-nav-prev');
    const next = el.querySelector<HTMLButtonElement>('.chapter-nav-next');
    expect(prev?.getAttribute('aria-label')).toBe('Previous chapter, 2');
    expect(next?.getAttribute('aria-label')).toBe('Next chapter, 4');

    next!.click();
    expect(navigate).toHaveBeenCalledWith(['/reader', 'JHN', 4]);
  });

  it('hides the previous button on the first chapter and next on the last', () => {
    const first = createAt(1, 21).fixture.nativeElement as HTMLElement;
    expect(first.querySelector('.chapter-nav-prev')).toBeNull();

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [Reader],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const last = createAt(21, 21).fixture.nativeElement as HTMLElement;
    expect(last.querySelector('.chapter-nav-next')).toBeNull();
  });

  it('changes chapter with the arrow keys', () => {
    const { navigate } = createAt(3, 21);

    press('ArrowRight');
    expect(navigate).toHaveBeenLastCalledWith(['/reader', 'JHN', 4]);
    press('ArrowLeft');
    expect(navigate).toHaveBeenLastCalledWith(['/reader', 'JHN', 2]);
  });

  it('ignores arrow keys while typing or with a menu open', () => {
    const { reader, navigate } = createAt(3, 21);
    const input = document.createElement('textarea');
    document.body.appendChild(input);

    press('ArrowRight', input);
    reader.menuVerses.set({ start: 1, end: 1 });
    press('ArrowRight');

    expect(navigate).not.toHaveBeenCalled();
    input.remove();
  });

  it('changes the text size within limits and remembers it', () => {
    const { fixture, reader } = createAt(3, 21);
    expect(reader.fontSize()).toBe(20);

    reader.largerText();
    fixture.detectChanges();
    expect(reader.fontSize()).toBe(22);
    expect(localStorage.getItem('readerFontSize')).toBe('22');
    const verses = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.verses');
    expect(verses?.style.fontSize).toBe('22px');

    for (let i = 0; i < 10; i++) reader.smallerText();
    expect(reader.fontSize()).toBe(16);
  });

  it('paints verses with the pen and saves the highlight', () => {
    const { reader } = createAt(3, 21);
    const http = TestBed.inject(HttpTestingController);
    reader.choosePen('green');
    expect(reader.penOn()).toBe(true);

    reader.onPenDown(new MouseEvent('mousedown', { button: 0 }), 4);
    reader.onPenOver(2);
    expect(reader.verseColor(3)).toBe('var(--hl-green)');
    reader.onPenUp();

    const req = http.expectOne((r) => r.url.endsWith('/api/highlights') && r.method === 'POST');
    expect(req.request.body).toMatchObject({ color: 'green', startVerse: 2, endVerse: 4 });
    expect(reader.justMarked()).toEqual({ start: 2, end: 4, color: 'green' });
    expect(reader.verseColor(2)).toBe('var(--hl-green)');

    req.flush({ id: 7, color: 'green', book: 'JHN', chapter: 3, startVerse: 2, endVerse: 4 });
    expect(reader.highlights().map((h) => h.id)).toEqual([7]);
    expect(localStorage.getItem('readerPen')).toBe('green');
  });

  it('erases highlights the pen passes over', () => {
    const { reader } = createAt(3, 21);
    const http = TestBed.inject(HttpTestingController);
    reader.highlights.set([
      { id: 1, color: 'yellow', book: 'JHN', chapter: 3, startVerse: 1, endVerse: 2 },
      { id: 2, color: 'blue', book: 'JHN', chapter: 3, startVerse: 8, endVerse: 9 },
    ] as never);
    reader.choosePen('erase');

    reader.onPenDown(new MouseEvent('mousedown', { button: 0 }), 2);
    reader.onPenUp();

    http.expectOne((r) => r.url.endsWith('/api/highlights/1') && r.method === 'DELETE');
    expect(reader.highlights().map((h) => h.id)).toEqual([2]);
  });

  it('puts the pen away with Escape', () => {
    const { reader } = createAt(3, 21);
    reader.togglePen();
    press('Escape');
    expect(reader.penOn()).toBe(false);
  });

  it('lists the chapter notes in the margin in verse order, and opens one', () => {
    const { fixture, reader } = createAt(3, 21);
    const note = (id: number, start: number, end: number, content: string) =>
      ({
        id,
        kind: 'reflection',
        content,
        book: 'JHN',
        chapter: 3,
        startVerse: start,
        endVerse: end,
        boards: [],
      }) as never;
    reader.notes.set([note(2, 16, 17, 'God so loved.'), note(1, 1, 1, 'By night.')]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const cards = [...el.querySelectorAll<HTMLElement>('.margin-note')];
    expect(cards.map((c) => c.querySelector('.margin-ref')!.textContent)).toEqual([
      'v. 1',
      'vv. 16–17',
    ]);
    expect(el.querySelector('.reader-body')!.classList).toContain('with-notes');

    cards[1].dispatchEvent(new Event('pointerenter'));
    fixture.detectChanges();
    expect(reader.inHoveredNote(16)).toBe(true);
    expect(reader.inHoveredNote(1)).toBe(false);
    expect(cards[1].classList).toContain('active');

    cards[1].click();
    fixture.detectChanges();
    expect(reader.selectedNote()?.id).toBe(2);
  });

  it('has no margin when the chapter has no notes', () => {
    const { fixture } = createAt(3, 21);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.margin-notes')).toBeNull();
    expect(el.querySelector('.reader-body')!.classList).not.toContain('with-notes');
  });

  it('shows older fixed-colour highlights as yellow', () => {
    expect(highlightColor('pink')).toBe('var(--hl-pink)');
    expect(highlightColor('#d9a441')).toBe('var(--hl-yellow)');
  });
});
