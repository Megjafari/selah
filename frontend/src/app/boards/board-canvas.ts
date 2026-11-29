import {
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  CardPosition,
  Note,
  NotesApi,
  formatLibrarySource,
  formatReference,
} from '../notes/notes-api';

interface Point {
  x: number;
  y: number;
}

interface View {
  x: number; // screen offset of the canvas origin
  y: number;
  zoom: number;
}

type Gesture =
  | { kind: 'drag'; noteId: number; pointerStart: Point; cardStart: Point; moved: boolean }
  | { kind: 'pan'; pointerStart: Point; viewStart: View }
  | { kind: 'pinch'; distance: number; mid: Point; viewStart: View };

export const CARD_WIDTH = 240;
const GRID_X = 280;
const GRID_Y = 220;
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2;
const SAVE_DELAY_MS = 500;

// Places notes that have no saved position in a grid, to the right of the
// cards that are already placed so nothing overlaps.
export function layoutUnplaced(notes: Note[], saved: Map<number, Point>): Map<number, Point> {
  const result = new Map(saved);
  const unplaced = notes.filter((n) => !saved.has(n.id));
  if (unplaced.length === 0) return result;

  const placedXs = [...saved.values()].map((p) => p.x);
  const startX = placedXs.length > 0 ? Math.max(...placedXs) + GRID_X : 40;
  const columns = Math.max(1, Math.ceil(Math.sqrt(unplaced.length)));
  unplaced.forEach((note, i) => {
    result.set(note.id, {
      x: startX + (i % columns) * GRID_X,
      y: 40 + Math.floor(i / columns) * GRID_Y,
    });
  });
  return result;
}

@Component({
  selector: 'app-board-canvas',
  templateUrl: './board-canvas.html',
  styleUrl: './board-canvas.css',
})
export class BoardCanvas implements OnDestroy {
  private api = inject(NotesApi);

  boardId = input.required<number>();
  notes = input.required<Note[]>();
  bookNames = input<Record<string, string>>({});

  viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');

  positions = signal(new Map<number, Point>());
  view = signal<View>({ x: 0, y: 0, zoom: 1 });
  activeNoteId = signal<number | null>(null);
  // Stacking order: the card touched last is drawn on top.
  zOrder = signal(new Map<number, number>());
  private zCounter = 0;
  saveState = signal<'idle' | 'saving' | 'saved' | 'error'>('idle');
  loaded = signal(false);

  readonly cardWidth = CARD_WIDTH;

  worldTransform = computed(() => {
    const v = this.view();
    return `translate(${v.x}px, ${v.y}px) scale(${v.zoom})`;
  });

  zoomPercent = computed(() => Math.round(this.view().zoom * 100));

  private savedPositions = new Map<number, Point>();
  private dirty = new Set<number>();
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private pointers = new Map<number, Point>();
  private gesture: Gesture | null = null;

  constructor() {
    // Load the saved layout whenever the board changes.
    effect(() => {
      const boardId = this.boardId();
      untracked(() => this.loadLayout(boardId));
    });

    // Give new notes (e.g. just added to the board) a spot.
    effect(() => {
      const notes = this.notes();
      if (!untracked(this.loaded)) return;
      untracked(() => this.placeUnplaced(notes, this.positions(), this.visibleCenter()));
    });
  }

  ngOnDestroy() {
    this.flushSave();
  }

  // Where the note comes from: a Bible passage or a library book.
  reference(note: Note): string | null {
    return formatReference(note, this.bookNames()) ?? formatLibrarySource(note);
  }

  position(noteId: number): Point {
    return this.positions().get(noteId) ?? { x: 0, y: 0 };
  }

  // ---- Pointer gestures: drag a card, pan the background, pinch to zoom ----

  onCardPointerDown(event: PointerEvent, note: Note) {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    if ((event.target as HTMLElement | null)?.closest?.('a, button')) return;
    event.stopPropagation();
    this.capture(event);
    this.bringToFront(note.id);
    this.gesture = {
      kind: 'drag',
      noteId: note.id,
      pointerStart: { x: event.clientX, y: event.clientY },
      cardStart: this.position(note.id),
      moved: false,
    };
  }

  onBackgroundPointerDown(event: PointerEvent) {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    this.capture(event);
    this.activeNoteId.set(null);

    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.gesture = {
        kind: 'pinch',
        distance: Math.hypot(a.x - b.x, a.y - b.y),
        mid: this.toLocal({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }),
        viewStart: this.view(),
      };
    } else {
      this.gesture = {
        kind: 'pan',
        pointerStart: { x: event.clientX, y: event.clientY },
        viewStart: this.view(),
      };
    }
  }

  onPointerMove(event: PointerEvent) {
    if (!this.pointers.has(event.pointerId)) return;
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const g = this.gesture;
    if (!g) return;

    if (g.kind === 'drag') {
      const zoom = this.view().zoom;
      const dx = (event.clientX - g.pointerStart.x) / zoom;
      const dy = (event.clientY - g.pointerStart.y) / zoom;
      if (!g.moved && Math.hypot(dx, dy) < 3) return;
      g.moved = true;
      this.setPosition(g.noteId, { x: g.cardStart.x + dx, y: g.cardStart.y + dy });
    } else if (g.kind === 'pan') {
      this.view.set({
        ...g.viewStart,
        x: g.viewStart.x + event.clientX - g.pointerStart.x,
        y: g.viewStart.y + event.clientY - g.pointerStart.y,
      });
    } else if (g.kind === 'pinch' && this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const factor = Math.hypot(a.x - b.x, a.y - b.y) / g.distance;
      this.view.set(zoomAround(g.viewStart, g.mid, g.viewStart.zoom * factor));
    }
  }

  onPointerUp(event: PointerEvent) {
    this.pointers.delete(event.pointerId);
    const g = this.gesture;
    if (g?.kind === 'drag' && g.moved) {
      this.markDirty(g.noteId);
    }
    if (this.pointers.size === 0 || g?.kind === 'pinch') {
      this.gesture = null;
    }
  }

  // Trackpad: two-finger scroll pans, pinch (sent as ctrl+wheel) zooms.
  // Mouse wheel without ctrl pans vertically, like a document.
  onWheel(event: WheelEvent) {
    event.preventDefault();
    const v = this.view();
    if (event.ctrlKey || event.metaKey) {
      const factor = Math.exp(-event.deltaY * 0.01);
      this.view.set(
        zoomAround(v, this.toLocal({ x: event.clientX, y: event.clientY }), v.zoom * factor),
      );
    } else {
      this.view.set({ ...v, x: v.x - event.deltaX, y: v.y - event.deltaY });
    }
  }

  bringToFront(noteId: number) {
    this.activeNoteId.set(noteId);
    this.zOrder.update((order) => new Map(order).set(noteId, ++this.zCounter));
  }

  zIndex(noteId: number): number {
    return this.zOrder().get(noteId) ?? 0;
  }

  // ---- Keyboard: arrow keys move the focused card ----

  onCardKeydown(event: KeyboardEvent, note: Note) {
    const step = event.shiftKey ? 50 : 10;
    const delta: Record<string, Point> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    };
    const d = delta[event.key];
    if (!d) return;
    event.preventDefault();
    const p = this.position(note.id);
    this.setPosition(note.id, { x: p.x + d.x, y: p.y + d.y });
    this.markDirty(note.id);
  }

  // ---- Toolbar ----

  zoomBy(factor: number) {
    const rect = this.viewport().nativeElement.getBoundingClientRect();
    const center = { x: rect.width / 2, y: rect.height / 2 };
    this.view.update((v) => zoomAround(v, center, v.zoom * factor));
  }

  fit() {
    const points = [...this.positions().values()];
    const rect = this.viewport().nativeElement.getBoundingClientRect();
    if (points.length === 0 || rect.width === 0) {
      this.view.set({ x: 0, y: 0, zoom: 1 });
      return;
    }
    const pad = 40;
    const minX = Math.min(...points.map((p) => p.x));
    const minY = Math.min(...points.map((p) => p.y));
    const maxX = Math.max(...points.map((p) => p.x)) + CARD_WIDTH;
    const maxY = Math.max(...points.map((p) => p.y)) + 180;
    const zoom = clamp(
      Math.min((rect.width - pad * 2) / (maxX - minX), (rect.height - pad * 2) / (maxY - minY)),
      MIN_ZOOM,
      1,
    );
    this.view.set({
      zoom,
      x: (rect.width - (maxX - minX) * zoom) / 2 - minX * zoom,
      y: (rect.height - (maxY - minY) * zoom) / 2 - minY * zoom,
    });
  }

  // ---- Persistence ----

  private loadLayout(boardId: number) {
    this.loaded.set(false);
    this.api.getLayout(boardId).subscribe({
      next: (layout) => {
        this.savedPositions = new Map(layout.map((p) => [p.noteId, { x: p.x, y: p.y }]));
        this.placeUnplaced(this.notes(), this.savedPositions);
        this.loaded.set(true);
        setTimeout(() => this.fit());
      },
      error: () => {
        this.positions.set(layoutUnplaced(this.notes(), new Map()));
        this.loaded.set(true);
        this.saveState.set('error');
      },
    });
  }

  // Puts notes without a position in free spots and saves those spots, so
  // cards the user never touched stay where they first appeared.
  // `near`: put new cards around this canvas point (e.g. the middle of the
  // screen) instead of in the grid, so a note added now shows up in view.
  private placeUnplaced(notes: Note[], current: Map<number, Point>, near?: Point) {
    const added = notes.filter((n) => !current.has(n.id)).map((n) => n.id);
    const next = near ? new Map(current) : layoutUnplaced(notes, current);
    if (near) {
      added.forEach((id, i) =>
        next.set(id, { x: near.x - CARD_WIDTH / 2 + i * 24, y: near.y - 60 + i * 24 }),
      );
    }
    this.positions.set(next);
    if (added.length > 0) {
      added.forEach((id) => this.dirty.add(id));
      this.flushSave();
    }
  }

  private setPosition(noteId: number, point: Point) {
    this.positions.update((map) => new Map(map).set(noteId, point));
  }

  private markDirty(noteId: number) {
    this.dirty.add(noteId);
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flushSave(), SAVE_DELAY_MS);
  }

  private flushSave() {
    clearTimeout(this.saveTimer);
    if (this.dirty.size === 0) return;

    const notesOnBoard = new Set(this.notes().map((n) => n.id));
    const positions: CardPosition[] = [...this.dirty]
      .filter((id) => notesOnBoard.has(id))
      .map((id) => ({ noteId: id, ...this.position(id) }));
    this.dirty.clear();
    if (positions.length === 0) return;

    this.saveState.set('saving');
    this.api.saveLayout(this.boardId(), positions).subscribe({
      next: () => {
        for (const p of positions) this.savedPositions.set(p.noteId, { x: p.x, y: p.y });
        this.saveState.set('saved');
      },
      error: () => {
        // Keep them dirty so the next move retries.
        for (const p of positions) this.dirty.add(p.noteId);
        this.saveState.set('error');
      },
    });
  }

  private capture(event: PointerEvent) {
    this.viewport().nativeElement.setPointerCapture?.(event.pointerId);
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }

  private visibleCenter(): Point {
    const rect = this.viewport().nativeElement.getBoundingClientRect();
    const v = this.view();
    return { x: (rect.width / 2 - v.x) / v.zoom, y: (rect.height / 2 - v.y) / v.zoom };
  }

  private toLocal(client: Point): Point {
    const rect = this.viewport().nativeElement.getBoundingClientRect();
    return { x: client.x - rect.left, y: client.y - rect.top };
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

// Zooms so the canvas point under `screen` stays under it.
export function zoomAround(view: View, screen: Point, nextZoom: number): View {
  const zoom = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
  const worldX = (screen.x - view.x) / view.zoom;
  const worldY = (screen.y - view.y) / view.zoom;
  return { zoom, x: screen.x - worldX * zoom, y: screen.y - worldY * zoom };
}
