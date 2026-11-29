import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { NotesApi, errorMessage, formatReference } from './notes-api';
import { environment } from '../../environments/environment';

describe('NotesApi', () => {
  let api: NotesApi;
  let http: HttpTestingController;
  const base = environment.apiUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(NotesApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends only the filters that are set', () => {
    api.listNotes({ q: 'grace', kind: undefined, boardId: 4 }).subscribe();

    const req = http.expectOne((r) => r.url === `${base}/api/notes`);
    expect(req.request.params.get('q')).toBe('grace');
    expect(req.request.params.get('boardId')).toBe('4');
    expect(req.request.params.has('kind')).toBe(false);
    req.flush([]);
  });

  it('creates a Bible note with its reference and no attribution for reflections', () => {
    api
      .createNote({
        content: '  Grace abounds ',
        kind: 'reflection',
        attribution: 'ignored',
        boardIds: [1],
        reference: { book: 'ROM', chapter: 5, startVerse: 20, endVerse: 21 },
      })
      .subscribe();

    const req = http.expectOne(`${base}/api/notes`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      content: 'Grace abounds',
      kind: 'reflection',
      attribution: '',
      boardIds: [1],
      book: 'ROM',
      chapter: 5,
      startVerse: 20,
      endVerse: 21,
    });
    req.flush({});
  });

  it('updates a standalone quote without a Bible reference', () => {
    api
      .updateNote(7, {
        content: 'Pain insists upon being attended to.',
        kind: 'quote',
        attribution: ' C.S. Lewis ',
        boardIds: [],
        reference: null,
      })
      .subscribe();

    const req = http.expectOne(`${base}/api/notes/7`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      content: 'Pain insists upon being attended to.',
      kind: 'quote',
      attribution: 'C.S. Lewis',
      boardIds: [],
    });
    req.flush(null);
  });
});

describe('formatReference', () => {
  it('uses the book name and collapses single verses', () => {
    const note = { book: 'ROM', chapter: 5, startVerse: 20, endVerse: 20 };
    expect(formatReference(note, { ROM: 'Romans' })).toBe('Romans 5:20');
    expect(formatReference({ ...note, endVerse: 21 })).toBe('ROM 5:20–21');
  });

  it('returns null for standalone notes', () => {
    expect(
      formatReference({ book: null, chapter: null, startVerse: null, endVerse: null }),
    ).toBeNull();
  });
});

describe('errorMessage', () => {
  it('shows the plain-text reason from the API', () => {
    expect(
      errorMessage({ error: "You already have a board named 'Grace'.", status: 409 }, 'x'),
    ).toBe("You already have a board named 'Grace'.");
  });

  it('falls back when there is no readable reason', () => {
    expect(errorMessage({ error: { title: 'Bad' }, status: 400 }, 'Fallback')).toBe('Fallback');
  });
});
