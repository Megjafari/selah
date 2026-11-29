import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BoardCanvas, layoutUnplaced, zoomAround } from './board-canvas';
import { Note } from '../notes/notes-api';
import { environment } from '../../environments/environment';

function note(id: number, content = `Note ${id}`): Note {
  return {
    id,
    workspace: 'shared',
    kind: 'reflection',
    content,
    attribution: null,
    book: null,
    chapter: null,
    startVerse: null,
    endVerse: null,
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: null,
    boards: [],
  };
}

describe('layoutUnplaced', () => {
  it('keeps saved positions and puts new notes to the right of them', () => {
    const saved = new Map([[1, { x: 500, y: 100 }]]);
    const result = layoutUnplaced([note(1), note(2), note(3)], saved);

    expect(result.get(1)).toEqual({ x: 500, y: 100 });
    expect(result.get(2)!.x).toBeGreaterThan(500);
    expect(result.get(3)).not.toEqual(result.get(2));
  });

  it('starts at the origin when nothing is placed yet', () => {
    expect(layoutUnplaced([note(1)], new Map()).get(1)).toEqual({ x: 40, y: 40 });
  });
});

describe('zoomAround', () => {
  it('keeps the point under the cursor in place', () => {
    const view = { x: 100, y: 50, zoom: 1 };
    const cursor = { x: 300, y: 200 };
    const next = zoomAround(view, cursor, 2);

    const worldBefore = { x: (cursor.x - view.x) / view.zoom, y: (cursor.y - view.y) / view.zoom };
    const worldAfter = { x: (cursor.x - next.x) / next.zoom, y: (cursor.y - next.y) / next.zoom };
    expect(worldAfter).toEqual(worldBefore);
  });

  it('clamps the zoom level', () => {
    expect(zoomAround({ x: 0, y: 0, zoom: 1 }, { x: 0, y: 0 }, 10).zoom).toBe(2);
    expect(zoomAround({ x: 0, y: 0, zoom: 1 }, { x: 0, y: 0 }, 0.01).zoom).toBe(0.25);
  });
});

describe('BoardCanvas', () => {
  let http: HttpTestingController;
  const base = environment.apiUrl;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BoardCanvas],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
  });

  function create(notes: Note[], layout: { noteId: number; x: number; y: number }[]) {
    const fixture = TestBed.createComponent(BoardCanvas);
    fixture.componentRef.setInput('boardId', 3);
    fixture.componentRef.setInput('notes', notes);
    fixture.detectChanges();
    http.expectOne(`${base}/api/boards/3/layout`).flush(layout);
    fixture.detectChanges();
    // Cards without a saved spot are placed and saved right away.
    const unplaced = notes.filter((n) => !layout.some((p) => p.noteId === n.id));
    if (unplaced.length > 0) {
      const save = http.expectOne((r) => r.method === 'PUT');
      expect(save.request.body.positions.map((p: { noteId: number }) => p.noteId)).toEqual(
        unplaced.map((n) => n.id),
      );
      save.flush(null);
    }
    return fixture;
  }

  function pointer(type: string, x: number, y: number): PointerEvent {
    return new PointerEvent(type, {
      clientX: x,
      clientY: y,
      pointerId: 1,
      button: 0,
      bubbles: true,
      pointerType: 'mouse',
    });
  }

  it('places cards at their saved positions and renders every note', () => {
    const fixture = create([note(7, 'Placed'), note(8, 'New')], [{ noteId: 7, x: 10, y: 20 }]);
    const canvas = fixture.componentInstance;

    expect(canvas.position(7)).toEqual({ x: 10, y: 20 });
    expect(canvas.position(8).x).toBeGreaterThan(10);
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Placed');
    expect(text).toContain('New');
  });

  it('saves only the dragged card after the drag ends', () => {
    vi.useFakeTimers();
    const fixture = create([note(7), note(8)], [{ noteId: 7, x: 0, y: 0 }]);
    const canvas = fixture.componentInstance;
    const card = (fixture.nativeElement as HTMLElement).querySelector(
      '.canvas-card',
    ) as HTMLElement;

    const viewport = (fixture.nativeElement as HTMLElement).querySelector('.canvas-viewport')!;
    card.dispatchEvent(pointer('pointerdown', 100, 100));
    viewport.dispatchEvent(pointer('pointermove', 160, 130));
    viewport.dispatchEvent(pointer('pointerup', 160, 130));
    expect(canvas.position(7)).toEqual({ x: 60, y: 30 });

    vi.advanceTimersByTime(600);
    const req = http.expectOne(
      (r) => r.method === 'PUT' && r.url === `${base}/api/boards/3/layout`,
    );
    expect(req.request.body).toEqual({ positions: [{ noteId: 7, x: 60, y: 30 }] });
    req.flush(null);
    expect(canvas.saveState()).toBe('saved');
  });

  it('does not save a click without movement', () => {
    vi.useFakeTimers();
    const fixture = create([note(7)], [{ noteId: 7, x: 0, y: 0 }]);
    const canvas = fixture.componentInstance;

    const root = fixture.nativeElement as HTMLElement;
    const viewport = root.querySelector('.canvas-viewport')!;
    root.querySelector('.canvas-card')!.dispatchEvent(pointer('pointerdown', 100, 100));
    viewport.dispatchEvent(pointer('pointermove', 101, 101));
    viewport.dispatchEvent(pointer('pointerup', 101, 101));
    expect(canvas.position(7)).toEqual({ x: 0, y: 0 });

    vi.advanceTimersByTime(600);
    http.expectNone((r) => r.method === 'PUT');
  });

  it('moves the focused card with the arrow keys', () => {
    vi.useFakeTimers();
    const fixture = create([note(7)], [{ noteId: 7, x: 0, y: 0 }]);
    const canvas = fixture.componentInstance;

    canvas.onCardKeydown(
      new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true }),
      canvas.notes()[0],
    );

    expect(canvas.position(7)).toEqual({ x: 50, y: 0 });
    vi.advanceTimersByTime(600);
    http.expectOne((r) => r.method === 'PUT').flush(null);
  });

  it('puts a note added while open in the middle of the view and saves it', () => {
    const fixture = create([note(7)], [{ noteId: 7, x: 0, y: 0 }]);
    const canvas = fixture.componentInstance;
    canvas.view.set({ x: -1000, y: -500, zoom: 1 });

    fixture.componentRef.setInput('notes', [note(7), note(8)]);
    fixture.detectChanges();

    const save = http.expectOne((r) => r.method === 'PUT');
    expect(save.request.body.positions.map((p: { noteId: number }) => p.noteId)).toEqual([8]);
    save.flush(null);
    // Visible area starts at canvas x 1000, so the card lands to the right of it.
    expect(canvas.position(8).x).toBeGreaterThanOrEqual(1000 - 240);
    expect(canvas.position(7)).toEqual({ x: 0, y: 0 });
  });

  it('pans when the background is dragged', () => {
    const fixture = create([note(7)], [{ noteId: 7, x: 0, y: 0 }]);
    const canvas = fixture.componentInstance;
    const start = canvas.view();

    const viewport = (fixture.nativeElement as HTMLElement).querySelector('.canvas-viewport')!;
    viewport.dispatchEvent(pointer('pointerdown', 10, 10));
    viewport.dispatchEvent(pointer('pointermove', 40, 25));
    viewport.dispatchEvent(pointer('pointerup', 40, 25));

    expect(canvas.view()).toEqual({ ...start, x: start.x + 30, y: start.y + 15 });
  });
});
