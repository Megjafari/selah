import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { NoteEditor } from './note-editor';
import { Note } from './notes-api';
import { environment } from '../../environments/environment';

describe('NoteEditor', () => {
  let http: HttpTestingController;
  const base = environment.apiUrl;

  const existing: Note = {
    id: 7,
    kind: 'quote',
    content: 'Old text',
    attribution: 'Someone',
    book: 'JHN',
    chapter: 3,
    startVerse: 16,
    endVerse: 16,
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: null,
    boards: [{ id: 4, name: 'Grace' }],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NoteEditor],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function create(inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(NoteEditor);
    for (const [key, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(key, value);
    }
    fixture.detectChanges();
    http.expectOne(`${base}/api/boards`).flush([
      { id: 4, name: 'Grace', description: null, createdAt: '', noteCount: 1 },
      { id: 5, name: 'Faith', description: null, createdAt: '', noteCount: 0 },
    ]);
    return fixture;
  }

  it('prefills an existing note and keeps its Bible reference on save', () => {
    const fixture = create({ note: existing });
    const editor = fixture.componentInstance;
    expect(editor.content()).toBe('Old text');
    expect(editor.kind()).toBe('quote');
    expect(editor.selectedBoardIds()).toEqual([4]);

    let saved = false;
    editor.saved.subscribe(() => (saved = true));
    editor.toggleBoard(5);
    editor.save();

    const req = http.expectOne(`${base}/api/notes/7`);
    expect(req.request.body).toMatchObject({ book: 'JHN', chapter: 3, boardIds: [4, 5] });
    req.flush(null);
    expect(saved).toBe(true);
  });

  it('creates a note on the preset board', () => {
    const fixture = create({ presetBoardIds: [5] });
    const editor = fixture.componentInstance;
    editor.content.set('A standalone thought');
    editor.save();

    const req = http.expectOne(`${base}/api/notes`);
    expect(req.request.body).toEqual({
      content: 'A standalone thought',
      kind: 'reflection',
      attribution: '',
      boardIds: [5],
    });
    req.flush({});
  });

  it('does not save empty notes', () => {
    const fixture = create();
    fixture.componentInstance.content.set('   ');
    fixture.componentInstance.save();
    http.expectNone(`${base}/api/notes`);
  });

  it('shows the reason when a new board name is taken', () => {
    const fixture = create();
    const editor = fixture.componentInstance;
    editor.newBoardName.set('grace');
    editor.createBoard();

    http
      .expectOne(`${base}/api/boards`)
      .flush("You already have a board named 'grace'.", { status: 409, statusText: 'Conflict' });

    expect(editor.error()).toBe("You already have a board named 'grace'.");
    expect(editor.selectedBoardIds()).toEqual([]);
  });
});
