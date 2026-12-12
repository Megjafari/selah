import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BoardCanvas, layoutUnplaced, zoomAround } from './board-canvas';
import { Note } from '../notes/notes-api';
import { CanvasElement, DEFAULT_STYLE } from './canvas/canvas-elements';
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
    expect(zoomAround({ x: 0, y: 0, zoom: 1 }, { x: 0, y: 0 }, 10).zoom).toBe(5);
    expect(zoomAround({ x: 0, y: 0, zoom: 1 }, { x: 0, y: 0 }, 0.01).zoom).toBe(0.05);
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
    vi.restoreAllMocks();
    http.verify();
  });

  function create(
    notes: Note[],
    layout: { noteId: number; x: number; y: number }[],
    elements: CanvasElement[] = [],
  ) {
    const fixture = TestBed.createComponent(BoardCanvas);
    fixture.componentRef.setInput('boardId', 3);
    fixture.componentRef.setInput('notes', notes);
    fixture.detectChanges();
    http.expectOne(`${base}/api/boards/3/layout`).flush(layout);
    http.expectOne(`${base}/api/boards/3/elements`).flush(elements);
    fixture.detectChanges();
    // Cards without a saved spot are placed and saved right away.
    const unplaced = notes.filter((n) => !layout.some((p) => p.noteId === n.id));
    if (unplaced.length > 0) {
      const save = http.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/layout'));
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

  it('pans when the background is dragged with the hand tool', () => {
    const fixture = create([note(7)], [{ noteId: 7, x: 0, y: 0 }]);
    const canvas = fixture.componentInstance;
    const start = canvas.view();
    canvas.setTool('hand');

    const viewport = (fixture.nativeElement as HTMLElement).querySelector('.canvas-viewport')!;
    viewport.dispatchEvent(pointer('pointerdown', 10, 10));
    viewport.dispatchEvent(pointer('pointermove', 40, 25));
    viewport.dispatchEvent(pointer('pointerup', 40, 25));

    expect(canvas.view()).toEqual({ ...start, x: start.x + 30, y: start.y + 15 });
  });

  describe('drawing', () => {
    const rect = (id: string, x = 0, y = 0, z = 1): CanvasElement => ({
      id,
      type: 'rectangle',
      x,
      y,
      width: 100,
      height: 50,
      z,
      data: { ...DEFAULT_STYLE, text: '' },
    });

    function savedElements() {
      const req = http.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/elements'));
      const body = req.request.body as { upserts: CanvasElement[]; deletes: string[] };
      req.flush(null);
      return body;
    }

    function viewportOf(fixture: ReturnType<typeof create>) {
      return (fixture.nativeElement as HTMLElement).querySelector('.canvas-viewport')!;
    }

    it('shows saved shapes under the cards', () => {
      const fixture = create([], [], [rect('a', 10, 20), { ...rect('b'), type: 'ellipse', z: 2 }]);
      const els = (fixture.nativeElement as HTMLElement).querySelectorAll('.canvas-el');

      expect(els.length).toBe(2);
      expect((els[0] as HTMLElement).style.transform).toBe('translate(10px, 20px)');
      expect(els[1].querySelector('ellipse')).not.toBeNull();
    });

    it('draws a rectangle by dragging, selects it and saves it', () => {
      vi.useFakeTimers();
      const fixture = create([], []);
      const canvas = fixture.componentInstance;
      canvas.setTool('rectangle');

      const viewport = viewportOf(fixture);
      viewport.dispatchEvent(pointer('pointerdown', 20, 30));
      viewport.dispatchEvent(pointer('pointermove', 140, 110));
      viewport.dispatchEvent(pointer('pointerup', 140, 110));

      const [el] = [...canvas.elements().values()];
      expect(el).toMatchObject({ type: 'rectangle', x: 20, y: 30, width: 120, height: 80 });
      expect(canvas.selection().has(el.id)).toBe(true);
      expect(canvas.tool()).toBe('select');

      vi.advanceTimersByTime(600);
      const body = savedElements();
      expect(body.upserts.map((e) => e.id)).toEqual([el.id]);
      expect(body.deletes).toEqual([]);
    });

    it('makes a shape of the default size on a plain click', () => {
      const fixture = create([], []);
      const canvas = fixture.componentInstance;
      canvas.setTool('diamond');

      const viewport = viewportOf(fixture);
      viewport.dispatchEvent(pointer('pointerdown', 200, 200));
      viewport.dispatchEvent(pointer('pointerup', 200, 200));

      const [el] = [...canvas.elements().values()];
      expect(el).toMatchObject({ type: 'diamond', x: 120, y: 150, width: 160, height: 100 });
    });

    it('writes text with the text tool and drops an empty text box', () => {
      const fixture = create([], []);
      const canvas = fixture.componentInstance;
      canvas.setTool('text');
      const viewport = viewportOf(fixture);

      viewport.dispatchEvent(pointer('pointerdown', 50, 50));
      fixture.detectChanges();
      expect(canvas.editingId()).not.toBeNull();
      canvas.draftText.set('Pride comes first');
      canvas.commitEditing();
      const texts = [...canvas.elements().values()];
      expect(texts.map((e) => e.data.text)).toEqual(['Pride comes first']);

      canvas.setTool('text');
      viewport.dispatchEvent(pointer('pointerdown', 300, 300));
      canvas.commitEditing();
      expect(canvas.elements().size).toBe(1);
    });

    it('edits the text inside a shape on double-click', () => {
      const fixture = create([], [], [rect('a', 0, 0)]);
      const canvas = fixture.componentInstance;

      canvas.onBackgroundDoubleClick(new MouseEvent('dblclick', { clientX: 50, clientY: 25 }));
      expect(canvas.editingId()).toBe('a');
      canvas.draftText.set('Pride');
      canvas.commitEditing();

      expect(canvas.elements().get('a')!.data.text).toBe('Pride');
      expect(canvas.elements().size).toBe(1);
    });

    it('selects with a box, moves the selection together and undoes it', () => {
      const fixture = create([], [], [rect('a', 0, 0), rect('b', 200, 0, 2), rect('c', 0, 400, 3)]);
      const canvas = fixture.componentInstance;
      const viewport = viewportOf(fixture);

      viewport.dispatchEvent(pointer('pointerdown', -10, -10));
      viewport.dispatchEvent(pointer('pointermove', 320, 80));
      viewport.dispatchEvent(pointer('pointerup', 320, 80));
      expect([...canvas.selection()].sort()).toEqual(['a', 'b']);
      fixture.detectChanges();

      const a = (fixture.nativeElement as HTMLElement).querySelector('[data-id="a"]')!;
      a.dispatchEvent(pointer('pointerdown', 10, 10));
      viewport.dispatchEvent(pointer('pointermove', 60, 30));
      viewport.dispatchEvent(pointer('pointerup', 60, 30));
      expect(canvas.elements().get('a')).toMatchObject({ x: 50, y: 20 });
      expect(canvas.elements().get('b')).toMatchObject({ x: 250, y: 20 });
      expect(canvas.elements().get('c')).toMatchObject({ x: 0, y: 400 });

      canvas.undo();
      expect(canvas.elements().get('a')).toMatchObject({ x: 0, y: 0 });
      canvas.redo();
      expect(canvas.elements().get('b')).toMatchObject({ x: 250, y: 20 });
    });

    it('draws with the pen in the chosen colour and thickness, and keeps the pen', () => {
      vi.useFakeTimers();
      const fixture = create([], []);
      const canvas = fixture.componentInstance;
      canvas.setTool('draw');
      fixture.detectChanges();
      expect(canvas.penPanel()).toBe(true);
      canvas.applyStyle({ stroke: 'blue', strokeWidth: 16 });

      const viewport = viewportOf(fixture);
      viewport.dispatchEvent(pointer('pointerdown', 20, 30));
      viewport.dispatchEvent(pointer('pointermove', 60, 50));
      viewport.dispatchEvent(pointer('pointermove', 100, 40));
      viewport.dispatchEvent(pointer('pointerup', 100, 40));
      fixture.detectChanges();

      const [el] = [...canvas.elements().values()];
      expect(el).toMatchObject({ type: 'draw', x: 20, y: 30, width: 80, height: 20 });
      expect(el.data).toMatchObject({ stroke: 'blue', strokeWidth: 16 });
      expect(el.data.points).toEqual([0, 0, 40, 20, 80, 10]);
      expect(canvas.tool()).toBe('draw');
      expect(canvas.selection().size).toBe(0);
      expect(canvas.style().stroke).toBe('ink');
      const path = (fixture.nativeElement as HTMLElement).querySelector('.canvas-el path')!;
      expect(path.getAttribute('stroke-width')).toBe('16');

      vi.advanceTimersByTime(600);
      expect(savedElements().upserts).toMatchObject([{ id: el.id, type: 'draw' }]);

      canvas.undo();
      expect(canvas.elements().size).toBe(0);
    });

    it('does not start editing text on a pen stroke', () => {
      const stroke: CanvasElement = {
        ...rect('s'),
        type: 'draw',
        data: { ...DEFAULT_STYLE, text: '', points: [0, 0, 100, 50] },
      };
      const fixture = create([], [], [stroke]);
      fixture.componentInstance.startEditing('s');

      expect(fixture.componentInstance.editingId()).toBeNull();
    });

    it('resizes from a corner handle', () => {
      const fixture = create([], [], [rect('a', 0, 0)]);
      const canvas = fixture.componentInstance;
      canvas.selection.set(new Set(['a']));
      fixture.detectChanges();

      const handle = (fixture.nativeElement as HTMLElement).querySelector('.canvas-handle-se')!;
      handle.dispatchEvent(pointer('pointerdown', 100, 50));
      viewportOf(fixture).dispatchEvent(pointer('pointermove', 150, 90));
      viewportOf(fixture).dispatchEvent(pointer('pointerup', 150, 90));

      expect(canvas.elements().get('a')).toMatchObject({ x: 0, y: 0, width: 150, height: 90 });
    });

    it('restyles the selection and uses the style for the next shape', () => {
      const fixture = create([], [], [rect('a')]);
      const canvas = fixture.componentInstance;
      canvas.selection.set(new Set(['a']));

      canvas.applyStyle({ fill: 'blue', strokeStyle: 'dashed' });

      expect(canvas.elements().get('a')!.data).toMatchObject({
        fill: 'blue',
        strokeStyle: 'dashed',
      });
      expect(canvas.style()).toMatchObject({ fill: 'blue', strokeStyle: 'dashed' });
    });

    it('deletes, duplicates and saves the changes', () => {
      vi.useFakeTimers();
      const fixture = create([], [], [rect('a'), rect('b', 300, 0, 2)]);
      const canvas = fixture.componentInstance;

      canvas.selection.set(new Set(['a']));
      canvas.deleteSelection();
      canvas.selection.set(new Set(['b']));
      canvas.duplicate();

      const copy = [...canvas.selection()][0];
      expect(copy).not.toBe('b');
      expect(canvas.elements().get(copy)).toMatchObject({ x: 324, y: 24 });

      vi.advanceTimersByTime(600);
      const body = savedElements();
      expect(body.deletes).toEqual(['a']);
      expect(body.upserts.map((e) => e.id)).toEqual([copy]);
    });

    it('switches tools and deletes with the keyboard, but not while typing', () => {
      const fixture = create([], [], [rect('a')]);
      const canvas = fixture.componentInstance;
      const key = (k: string, target: EventTarget = document.body, extra: KeyboardEventInit = {}) =>
        target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, ...extra }));

      key('r');
      expect(canvas.tool()).toBe('rectangle');
      key('v');
      canvas.selection.set(new Set(['a']));

      const input = document.createElement('input');
      document.body.appendChild(input);
      key('Delete', input);
      expect(canvas.elements().has('a')).toBe(true);
      input.remove();

      key('Delete');
      expect(canvas.elements().has('a')).toBe(false);
      key('z', document.body, { metaKey: true });
      expect(canvas.elements().has('a')).toBe(true);
    });

    it('keeps shortcuts working while a note card has focus', () => {
      const fixture = create([note(7)], [{ noteId: 7, x: 0, y: 0 }], [rect('a')]);
      const canvas = fixture.componentInstance;
      const card = (fixture.nativeElement as HTMLElement).querySelector('.canvas-card')!;

      card.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', metaKey: true, bubbles: true }));

      expect([...canvas.selection()]).toEqual(['a']);
    });

    it('scales a text box and its text from a corner, but only widens it from a side', () => {
      const text: CanvasElement = {
        id: 't',
        type: 'text',
        x: 0,
        y: 0,
        width: 200,
        height: 25,
        z: 1,
        data: { ...DEFAULT_STYLE, fontSize: 'md', text: 'Pride' },
      };
      const fixture = create([], [], [text]);
      const canvas = fixture.componentInstance;
      canvas.selection.set(new Set(['t']));
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      const viewport = viewportOf(fixture);

      expect(root.querySelectorAll('.canvas-handle').length).toBe(6);
      root.querySelector('.canvas-handle-se')!.dispatchEvent(pointer('pointerdown', 200, 25));
      viewport.dispatchEvent(pointer('pointermove', 400, 25));
      viewport.dispatchEvent(pointer('pointerup', 400, 25));

      const scaled = canvas.elements().get('t')!;
      expect(scaled).toMatchObject({ width: 400, height: 50 });
      expect(scaled.data.fontPx).toBe(36);
      expect(canvas.fontPx(scaled)).toBe(36);
      fixture.detectChanges();

      root.querySelector('.canvas-handle-e')!.dispatchEvent(pointer('pointerdown', 400, 25));
      viewport.dispatchEvent(pointer('pointermove', 300, 25));
      viewport.dispatchEvent(pointer('pointerup', 300, 25));
      expect(canvas.elements().get('t')).toMatchObject({ width: 300 });
      expect(canvas.elements().get('t')!.data.fontPx).toBe(36);

      canvas.undo();
      canvas.undo();
      expect(canvas.elements().get('t')).toMatchObject({ width: 200, height: 25 });
    });

    it('picking a text size replaces a scaled size and resizes the box', () => {
      const text: CanvasElement = {
        id: 't',
        type: 'text',
        x: 0,
        y: 0,
        width: 200,
        height: 50,
        z: 1,
        data: { ...DEFAULT_STYLE, fontSize: 'md', fontPx: 36, text: 'Pride' },
      };
      const fixture = create([], [], [text]);
      const canvas = fixture.componentInstance;
      canvas.selection.set(new Set(['t']));

      canvas.applyStyle({ fontSize: 'md' });

      const el = canvas.elements().get('t')!;
      expect(el.data.fontPx).toBeUndefined();
      expect(el.height).toBe(25);
    });

    it('lets clicks through an empty circle to the rectangle underneath', () => {
      const filledRect: CanvasElement = { ...rect('r', 0, 0, 1), width: 200, height: 100 };
      filledRect.data = { ...filledRect.data, fill: 'blue' };
      const circle: CanvasElement = {
        ...rect('c', 50, 0, 2),
        type: 'ellipse',
        width: 100,
        height: 100,
      };
      const fixture = create([], [], [filledRect, circle]);
      const canvas = fixture.componentInstance;
      const viewport = viewportOf(fixture);
      const click = (x: number, y: number) => {
        canvas.selection.set(new Set());
        viewport.dispatchEvent(pointer('pointerdown', x, y));
        viewport.dispatchEvent(pointer('pointerup', x, y));
        return [...canvas.selection()];
      };

      // Inside the circle's empty middle: the filled rectangle underneath.
      expect(click(100, 50)).toEqual(['r']);
      // On the circle's outline: the circle.
      expect(click(100, 1)).toEqual(['c']);
      // In the corner of the circle's frame, outside the circle itself.
      expect(click(55, 5)).toEqual(['r']);
    });

    it('drags a selected element from anywhere inside its frame', () => {
      const empty: CanvasElement = { ...rect('e', 0, 0, 1), width: 200, height: 100 };
      const fixture = create([], [], [empty]);
      const canvas = fixture.componentInstance;
      const viewport = viewportOf(fixture);

      // Not selected: the empty middle is not the shape.
      viewport.dispatchEvent(pointer('pointerdown', 100, 50));
      viewport.dispatchEvent(pointer('pointerup', 100, 50));
      expect(canvas.selection().size).toBe(0);

      canvas.selection.set(new Set(['e']));
      viewport.dispatchEvent(pointer('pointerdown', 100, 50));
      viewport.dispatchEvent(pointer('pointermove', 130, 70));
      viewport.dispatchEvent(pointer('pointerup', 130, 70));
      expect(canvas.elements().get('e')).toMatchObject({ x: 30, y: 20 });
    });

    it('aligns text left, centre or right, with sensible defaults', () => {
      const text: CanvasElement = {
        ...rect('t'),
        type: 'text',
        data: { ...DEFAULT_STYLE, text: 'Hi' },
      };
      const label: CanvasElement = {
        ...rect('r', 0, 200, 2),
        data: { ...DEFAULT_STYLE, text: 'Box' },
      };
      const fixture = create([], [], [text, label]);
      const canvas = fixture.componentInstance;
      const root = fixture.nativeElement as HTMLElement;
      const textStyle = (id: string) =>
        (root.querySelector(`[data-id="${id}"] .canvas-el-text`) as HTMLElement).style;

      expect(textStyle('t').textAlign).toBe('left');
      expect(textStyle('r').justifyContent).toBe('center');

      canvas.selection.set(new Set(['t']));
      expect(canvas.panelAlign()).toBe('left');
      canvas.applyStyle({ textAlign: 'center' });
      canvas.selection.set(new Set(['r']));
      canvas.applyStyle({ textAlign: 'right' });
      fixture.detectChanges();

      expect(textStyle('t').textAlign).toBe('center');
      expect(textStyle('r').textAlign).toBe('right');
      expect(textStyle('r').justifyContent).toBe('flex-end');
    });
  });

  describe('remembering the view', () => {
    beforeEach(() => localStorage.clear());

    it('opens a board where it was left', () => {
      vi.useFakeTimers();
      localStorage.setItem('canvasView:3', JSON.stringify({ x: -120, y: 40, zoom: 2.5 }));
      const fixture = create([], []);

      vi.advanceTimersByTime(0);
      expect(fixture.componentInstance.view()).toEqual({ x: -120, y: 40, zoom: 2.5 });
    });

    it('saves zoom and position as they change', () => {
      vi.useFakeTimers();
      const fixture = create([], []);
      const canvas = fixture.componentInstance;
      vi.advanceTimersByTime(0);

      canvas.view.set({ x: 10, y: 20, zoom: 0.5 });
      fixture.detectChanges();
      vi.advanceTimersByTime(400);

      expect(JSON.parse(localStorage.getItem('canvasView:3')!)).toEqual({
        x: 10,
        y: 20,
        zoom: 0.5,
        seenZ: 0,
      });
    });

    it('opens on drawings made since the user last looked, e.g. by an AI', () => {
      vi.useFakeTimers();
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        width: 800,
        height: 600,
      } as DOMRect);
      localStorage.setItem('canvasView:3', JSON.stringify({ x: -120, y: 40, zoom: 2.5, seenZ: 1 }));
      const box = (id: string, x: number, z: number): CanvasElement => ({
        id,
        type: 'rectangle',
        x,
        y: 0,
        width: 100,
        height: 50,
        z,
        data: { ...DEFAULT_STYLE, text: '' },
      });
      const fixture = create([], [], [box('old', 0, 1), box('new', 5000, 2)]);

      vi.advanceTimersByTime(0);
      expect(fixture.componentInstance.view()).toEqual({ x: -4650, y: 275, zoom: 1 });
    });

    it('ignores a saved view that makes no sense', () => {
      vi.useFakeTimers();
      localStorage.setItem('canvasView:3', JSON.stringify({ x: 'a', y: 0, zoom: 99 }));
      const fixture = create([], []);

      vi.advanceTimersByTime(0);
      expect(fixture.componentInstance.view().zoom).toBe(1);
    });
  });
});
