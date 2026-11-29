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
});
