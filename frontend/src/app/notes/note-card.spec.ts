import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NoteCard } from './note-card';
import { Note } from './notes-api';

describe('NoteCard', () => {
  const quote: Note = {
    id: 1,
    workspace: 'shared',
    kind: 'quote',
    content: 'Pain insists upon being attended to.',
    attribution: 'C.S. Lewis',
    book: null,
    chapter: null,
    startVerse: null,
    endVerse: null,
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: null,
    boards: [{ id: 3, name: 'Suffering' }],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NoteCard],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('shows a standalone quote with attribution and boards, without "Read in context"', () => {
    const fixture = TestBed.createComponent(NoteCard);
    fixture.componentRef.setInput('note', quote);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Pain insists upon being attended to.');
    expect(text).toContain('— C.S. Lewis');
    expect(text).toContain('Suffering');
    expect(text).not.toContain('Read in context');
  });

  it('shows the Bible reference with the book name', () => {
    const fixture = TestBed.createComponent(NoteCard);
    fixture.componentRef.setInput('note', {
      ...quote,
      kind: 'reflection',
      book: 'ROM',
      chapter: 5,
      startVerse: 20,
      endVerse: 21,
    });
    fixture.componentRef.setInput('bookNames', { ROM: 'Romans' });
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Romans 5:20–21');
    expect(text).toContain('Read in context');
  });

  it('links a note on a library book to the book, with its location', () => {
    const fixture = TestBed.createComponent(NoteCard);
    fixture.componentRef.setInput('note', {
      ...quote,
      workspace: 'library',
      libraryBookId: 5,
      libraryBookTitle: 'Mere Christianity',
      location: 'ch. 8',
    });
    fixture.detectChanges();
    const link = (fixture.nativeElement as HTMLElement).querySelector('a[href="/library/books/5"]');

    expect(link?.textContent?.trim()).toBe('Mere Christianity · ch. 8');
  });

  it('hides edit and delete when actions are off', () => {
    const fixture = TestBed.createComponent(NoteCard);
    fixture.componentRef.setInput('note', quote);
    fixture.componentRef.setInput('showActions', false);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Edit');
  });
});
