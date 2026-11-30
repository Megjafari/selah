import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { Reader } from './reader';

describe('Reader', () => {
  beforeEach(async () => {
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
});
