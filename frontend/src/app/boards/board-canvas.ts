import {
  Component,
  ElementRef,
  HostListener,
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
import {
  CanvasElement,
  DEFAULT_PEN,
  DEFAULT_SHAPE_SIZE,
  DEFAULT_STYLE,
  DEFAULT_TEXT_WIDTH,
  ElementStyle,
  arrowElement,
  arrowEnds,
  arrowPaths,
  routeArrows,
  ElementType,
  newId,
  scaleStroke,
  strokeElement,
  strokePath,
  FONT_PX,
  LINE_HEIGHT,
  fontPxOf,
  textAlignOf,
  TextAlign,
  scaleText,
  hitElement,
  containsPoint,
  HANDLES,
  Handle,
  Rect,
  SHAPES,
  boundsOf,
  bottomZ,
  cloneElements,
  createElement,
  dashArray,
  diffElements,
  fillVar,
  intersects,
  rectFromPoints,
  resizeRect,
  squareFromPoints,
  strokeVar,
  topZ,
  withDefaults,
} from './canvas/canvas-elements';
import { CanvasHistory, Snapshot } from './canvas/canvas-history';
import { CanvasToolbar, Tool } from './canvas/canvas-toolbar';
import { CanvasStylePanel } from './canvas/canvas-style-panel';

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
  | { kind: 'pinch'; distance: number; mid: Point; viewStart: View }
  | { kind: 'create'; id: string; start: Point; before: Snapshot; moved: boolean }
  | { kind: 'stroke'; id: string; points: Point[]; z: number; before: Snapshot }
  | { kind: 'arrow'; id: string; before: Snapshot; moved: boolean }
  | { kind: 'move'; start: Point; origins: Map<string, Point>; before: Snapshot; moved: boolean }
  | {
      kind: 'resize';
      id: string;
      handle: Handle;
      start: Point;
      rect: Rect;
      element: CanvasElement;
      before: Snapshot;
      moved: boolean;
    }
  | { kind: 'marquee'; start: Point; base: Set<string> };

export const CARD_WIDTH = 240;
const CARD_HEIGHT_GUESS = 180;
const GRID_X = 280;
const GRID_Y = 220;
// From a whole large board at a glance up to close detail.
export const MIN_ZOOM = 0.05;
export const MAX_ZOOM = 5;
const SAVE_DELAY_MS = 500;
const PASTE_OFFSET = 24;
// How close (in screen pixels) a click must be to a shape's outline.
const HIT_PX = 8;

const TOOL_KEYS: Record<string, Tool> = {
  v: 'select',
  h: 'hand',
  r: 'rectangle',
  o: 'ellipse',
  d: 'diamond',
  p: 'draw',
  a: 'arrow',
  t: 'text',
};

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

// A board's canvas: note cards that can be moved around, plus free-form
// shapes and text drawn with the tools in the toolbar.
@Component({
  selector: 'app-board-canvas',
  imports: [CanvasToolbar, CanvasStylePanel],
  templateUrl: './board-canvas.html',
  styleUrl: './board-canvas.css',
})
export class BoardCanvas implements OnDestroy {
  private api = inject(NotesApi);

  boardId = input.required<number>();
  notes = input.required<Note[]>();
  bookNames = input<Record<string, string>>({});

  viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');
  editor = viewChild<ElementRef<HTMLTextAreaElement>>('editor');

  positions = signal(new Map<number, Point>());
  view = signal<View>({ x: 0, y: 0, zoom: 1 });
  activeNoteId = signal<number | null>(null);
  // Stacking order: the card touched last is drawn on top.
  zOrder = signal(new Map<number, number>());
  private zCounter = 0;
  saveState = signal<'idle' | 'saving' | 'saved' | 'error'>('idle');
  loaded = signal(false);

  // ---- Drawing ----
  tool = signal<Tool>('select');
  elements = signal<Map<string, CanvasElement>>(new Map());
  selection = signal<Set<string>>(new Set());
  editingId = signal<string | null>(null);
  draftText = signal('');
  marquee = signal<Rect | null>(null);
  // Style for the next shape or text: the last one picked.
  style = signal<ElementStyle>(DEFAULT_STYLE);
  // Colour and thickness for the next pen stroke.
  penStyle = signal(DEFAULT_PEN);
  private historyVersion = signal(0);
  private history = new CanvasHistory();
  spaceHeld = signal(false);
  // The pointer is over something the select tool can grab.
  private hovering = signal(false);

  readonly cardWidth = CARD_WIDTH;

  worldTransform = computed(() => {
    const v = this.view();
    return `translate(${v.x}px, ${v.y}px) scale(${v.zoom})`;
  });

  zoomPercent = computed(() => Math.round(this.view().zoom * 100));

  sortedElements = computed(() => [...this.elements().values()].sort((a, b) => a.z - b.z));

  selectedElements = computed(() => {
    const els = this.elements();
    return [...this.selection()].map((id) => els.get(id)).filter((e): e is CanvasElement => !!e);
  });

  selectionBounds = computed(() => boundsOf(this.selectedElements()));

  // Resize handles only for a single element that is not being edited.
  resizable = computed(() => {
    const selected = this.selectedElements();
    return selected.length === 1 && this.editingId() === null ? selected[0] : null;
  });

  editingElement = computed(() => {
    const id = this.editingId();
    return id ? (this.elements().get(id) ?? null) : null;
  });

  panelStyle = computed<ElementStyle & { fontPx?: number }>(
    () =>
      this.selectedElements()[0]?.data ??
      (this.tool() === 'draw' ? { ...this.style(), ...this.penStyle() } : this.style()),
  );

  // The panel is for pen strokes only: the pen tool, or only strokes selected.
  penPanel = computed(() => {
    const selected = this.selectedElements();
    if (selected.length > 0) return selected.every((e) => e.type === 'draw');
    return this.tool() === 'draw';
  });

  panelAlign = computed<TextAlign>(() => {
    const first = this.selectedElements()[0];
    if (first) return textAlignOf(first);
    return this.style().textAlign ?? (this.tool() === 'text' ? 'left' : 'center');
  });

  showPanel = computed(() => this.selectedElements().length > 0 || isDrawingTool(this.tool()));

  showFill = computed(() => {
    const selected = this.selectedElements();
    if (selected.length > 0) return selected.some((e) => SHAPES.includes(e.type));
    return SHAPES.includes(this.tool() as ElementType);
  });

  // Arrows get thickness and line style, but no fill.
  showLine = computed(() => {
    const selected = this.selectedElements();
    if (selected.length > 0) return selected.some((e) => e.type === 'arrow');
    return this.tool() === 'arrow';
  });

  // An arrow's text is edited in a box around its middle.
  editorRect = computed<Rect | null>(() => {
    const el = this.editingElement();
    if (!el || el.type !== 'arrow') return el;
    const cx = el.x + el.width / 2;
    const cy = el.y + el.height / 2;
    return { x: cx - 100, y: cy - 30, width: 200, height: 60 };
  });

  canUndo = computed(() => (this.historyVersion(), this.history.canUndo));
  canRedo = computed(() => (this.historyVersion(), this.history.canRedo));

  cursor = computed(() => {
    if (this.spaceHeld() || this.tool() === 'hand') return 'grab';
    if (this.tool() === 'text') return 'text';
    if (this.tool() !== 'select') return 'crosshair';
    return this.hovering() ? 'move' : 'default';
  });

  private savedPositions = new Map<number, Point>();
  private dirty = new Set<number>();
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private pointers = new Map<number, Point>();
  private gesture: Gesture | null = null;

  private savedElements: Snapshot = new Map();
  private elementsLoaded = false;
  private elementSaveTimer: ReturnType<typeof setTimeout> | undefined;
  private elementSaveInFlight = false;
  private elementSaveQueued = false;
  private editBefore: Snapshot | null = null;
  private clipboard: CanvasElement[] = [];
  private pasteCount = 0;

  // The view (zoom and position) is remembered per board in this browser.
  private layoutDone = false;
  private elementsDone = false;
  private viewReady = false;
  // The board the current view belongs to (the input may already be the next one).
  private viewBoardId: number | null = null;
  private viewSaveTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    // Load the saved layout and drawings whenever the board changes.
    effect(() => {
      const boardId = this.boardId();
      untracked(() => {
        this.saveView();
        this.layoutDone = false;
        this.elementsDone = false;
        this.viewReady = false;
        this.loadLayout(boardId);
        this.loadElements(boardId);
      });
    });

    // Remember where the user was looking, and which drawings they have seen.
    effect(() => {
      this.view();
      this.elements();
      if (!this.viewReady) return;
      clearTimeout(this.viewSaveTimer);
      this.viewSaveTimer = setTimeout(() => this.saveView(), 300);
    });

    // Give new notes (e.g. just added to the board) a spot.
    effect(() => {
      const notes = this.notes();
      if (!untracked(this.loaded)) return;
      untracked(() => this.placeUnplaced(notes, this.positions(), this.visibleCenter()));
    });

    // Focus the text box as soon as editing starts.
    effect(() => {
      const editor = this.editor()?.nativeElement;
      if (!editor) return;
      queueMicrotask(() => {
        editor.focus();
        editor.select();
        this.autosize(editor);
      });
    });
  }

  ngOnDestroy() {
    this.commitEditing();
    this.flushSave();
    this.flushElements();
    this.saveView();
  }

  // Where the note comes from: a Bible passage or a library book.
  reference(note: Note): string | null {
    return formatReference(note, this.bookNames()) ?? formatLibrarySource(note);
  }

  position(noteId: number): Point {
    return this.positions().get(noteId) ?? { x: 0, y: 0 };
  }

  // ---- Element drawing helpers for the template ----

  stroke(el: CanvasElement): string {
    return strokeVar(el.data.stroke);
  }

  fill(el: CanvasElement): string {
    return fillVar(el.data.fill);
  }

  dash(el: CanvasElement): string | null {
    return dashArray(el.data.strokeStyle, el.data.strokeWidth);
  }

  align(el: CanvasElement): TextAlign {
    return textAlignOf(el);
  }

  // Text in a shape: lines up left, centre or right across the shape.
  justify(el: CanvasElement): string {
    const align = textAlignOf(el);
    return align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center';
  }

  fontPx(el: CanvasElement): number {
    return fontPxOf(el.data);
  }

  // Pen strokes keep the same points until they change, so the path is
  // worked out once per change.
  private paths = new WeakMap<number[], string>();

  strokePath(el: CanvasElement): string {
    const points = el.data.points;
    if (!points) return '';
    let d = this.paths.get(points);
    if (d === undefined) {
      d = strokePath(points);
      this.paths.set(points, d);
    }
    return d;
  }

  private arrows = new WeakMap<number[], { line: string; head: string }>();

  arrowPaths(el: CanvasElement): { line: string; head: string } {
    const points = el.data.points ?? [];
    let paths = this.arrows.get(points);
    if (!paths) {
      paths = arrowPaths(el);
      this.arrows.set(points, paths);
    }
    return paths;
  }

  inset(el: CanvasElement): number {
    return el.data.strokeWidth / 2;
  }

  diamondPoints(el: CanvasElement): string {
    const i = this.inset(el);
    const w = el.width;
    const h = el.height;
    return `${w / 2},${i} ${w - i},${h / 2} ${w / 2},${h - i} ${i},${h / 2}`;
  }

  isSelected(id: string): boolean {
    return this.selection().has(id);
  }

  // Every element has all eight handles. On text, the corners scale the
  // text and the sides change its width (its height follows the text);
  // top and bottom would only add empty space, so text has none there.
  handlesFor(el: CanvasElement): Handle[] {
    // shortcut: an arrow has no end handles yet; redraw it to aim it elsewhere.
    if (el.type === 'arrow') return [];
    return el.type === 'text' ? ['nw', 'ne', 'e', 'se', 'sw', 'w'] : HANDLES;
  }

  // ---- Pointer gestures ----

  onCardPointerDown(event: PointerEvent, note: Note) {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    if (this.tool() !== 'select' || this.spaceHeld()) return; // the tool acts on the background
    if ((event.target as HTMLElement | null)?.closest?.('a, button')) return;
    event.stopPropagation();
    this.commitEditing();
    this.selection.set(new Set());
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

  // Selects the element (Shift adds or removes it) and starts moving the selection.
  private pressElement(event: PointerEvent, el: CanvasElement, point: Point) {
    const selection = new Set(this.selection());
    if (event.shiftKey) {
      if (selection.has(el.id)) selection.delete(el.id);
      else selection.add(el.id);
    } else if (!selection.has(el.id)) {
      selection.clear();
      selection.add(el.id);
    }
    this.selection.set(selection);
    if (selection.has(el.id)) this.startMove(point);
  }

  private startMove(point: Point) {
    const els = this.elements();
    this.gesture = {
      kind: 'move',
      start: point,
      origins: new Map(
        [...this.selection()]
          .filter((id) => els.has(id))
          .map((id) => [id, { x: els.get(id)!.x, y: els.get(id)!.y }]),
      ),
      before: els,
      moved: false,
    };
  }

  onHandlePointerDown(event: PointerEvent, el: CanvasElement, handle: Handle) {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.stopPropagation();
    this.capture(event);
    this.gesture = {
      kind: 'resize',
      id: el.id,
      handle,
      start: this.toWorld(event),
      rect: { x: el.x, y: el.y, width: el.width, height: el.height },
      element: el,
      before: this.elements(),
      moved: false,
    };
  }

  onBackgroundPointerDown(event: PointerEvent) {
    const middle = event.pointerType === 'mouse' && event.button === 1;
    if (event.button !== 0 && event.pointerType === 'mouse' && !middle) return;
    this.capture(event);
    this.activeNoteId.set(null);
    this.commitEditing();

    if (this.pointers.size === 2) {
      // A second finger means zooming, not drawing: drop the stroke or arrow.
      if (this.gesture?.kind === 'stroke' || this.gesture?.kind === 'arrow')
        this.setElements(new Map(this.gesture.before));
      const [a, b] = [...this.pointers.values()];
      this.gesture = {
        kind: 'pinch',
        distance: Math.hypot(a.x - b.x, a.y - b.y),
        mid: this.toLocal({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }),
        viewStart: this.view(),
      };
      return;
    }

    const tool = this.tool();
    // Hand tool, space or middle button pan; so does one finger with the
    // select tool, since a phone has no other way to move around.
    const pan =
      tool === 'hand' ||
      this.spaceHeld() ||
      middle ||
      (tool === 'select' && event.pointerType === 'touch');
    if (pan) {
      this.gesture = {
        kind: 'pan',
        pointerStart: { x: event.clientX, y: event.clientY },
        viewStart: this.view(),
      };
      return;
    }

    const point = this.toWorld(event);
    if (tool === 'text') {
      event.preventDefault();
      this.addText(point);
      return;
    }
    if (tool === 'draw') {
      event.preventDefault();
      const before = this.elements();
      const z = topZ(before.values()) + 1;
      const el = strokeElement(newId(), [point], this.penStyleFull(), z);
      this.setElements(new Map(before).set(el.id, el));
      this.gesture = { kind: 'stroke', id: el.id, points: [point], z, before };
      return;
    }
    if (tool === 'arrow') {
      event.preventDefault();
      const before = this.elements();
      const from = this.fastenableAt(point);
      const el = arrowElement(
        newId(),
        point,
        point,
        { ...this.style(), text: '', from: from?.id },
        topZ(before.values()) + 1,
      );
      this.setElements(new Map(before).set(el.id, el));
      this.gesture = { kind: 'arrow', id: el.id, before, moved: false };
      return;
    }
    if (isDrawingTool(tool)) {
      const before = this.elements();
      const el = createElement(
        tool as ElementType,
        { ...point, width: 1, height: 1 },
        this.style(),
        topZ(before.values()) + 1,
      );
      this.setElements(new Map(before).set(el.id, el));
      this.selection.set(new Set([el.id]));
      this.gesture = { kind: 'create', id: el.id, start: point, before, moved: false };
      return;
    }

    // Select tool. A selected element can be dragged from anywhere in its
    // frame; otherwise the topmost element under the pointer is picked by
    // its real outline, so an empty circle on a rectangle lets clicks
    // through to the rectangle.
    if (!event.shiftKey && this.inSelectedFrame(point)) {
      this.startMove(point);
      return;
    }
    const hit = this.hitAt(point);
    if (hit) {
      this.pressElement(event, hit, point);
      return;
    }

    // Empty canvas: drag out a box to select several elements.
    const base = event.shiftKey ? new Set(this.selection()) : new Set<string>();
    this.selection.set(base);
    this.gesture = { kind: 'marquee', start: point, base };
  }

  onPointerMove(event: PointerEvent) {
    if (!this.pointers.has(event.pointerId)) {
      this.updateHover(event);
      return;
    }
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const g = this.gesture;
    if (!g) return;

    switch (g.kind) {
      case 'drag': {
        const zoom = this.view().zoom;
        const dx = (event.clientX - g.pointerStart.x) / zoom;
        const dy = (event.clientY - g.pointerStart.y) / zoom;
        if (!g.moved && Math.hypot(dx, dy) < 3) return;
        g.moved = true;
        this.setPosition(g.noteId, { x: g.cardStart.x + dx, y: g.cardStart.y + dy });
        return;
      }
      case 'pan':
        this.view.set({
          ...g.viewStart,
          x: g.viewStart.x + event.clientX - g.pointerStart.x,
          y: g.viewStart.y + event.clientY - g.pointerStart.y,
        });
        return;
      case 'pinch': {
        if (this.pointers.size !== 2) return;
        const [a, b] = [...this.pointers.values()];
        const factor = Math.hypot(a.x - b.x, a.y - b.y) / g.distance;
        this.view.set(zoomAround(g.viewStart, g.mid, g.viewStart.zoom * factor));
        return;
      }
      case 'create': {
        const point = this.toWorld(event);
        const distance = Math.hypot(point.x - g.start.x, point.y - g.start.y) * this.view().zoom;
        if (!g.moved && distance < 4) return;
        g.moved = true;
        const rect = event.shiftKey
          ? squareFromPoints(g.start, point)
          : rectFromPoints(g.start, point);
        this.updateElement(g.id, {
          ...rect,
          width: Math.max(1, rect.width),
          height: Math.max(1, rect.height),
        });
        return;
      }
      case 'stroke': {
        // Coalesced events give every point the pointer passed, so fast
        // strokes stay smooth.
        const events = event.getCoalescedEvents?.() ?? [];
        const minStep = 1 / this.view().zoom;
        for (const e of events.length > 0 ? events : [event]) {
          const point = this.toWorld(e);
          const last = g.points[g.points.length - 1];
          if (Math.hypot(point.x - last.x, point.y - last.y) >= minStep) g.points.push(point);
        }
        const el = strokeElement(g.id, g.points, this.penStyleFull(), g.z);
        this.setElements(new Map(this.elements()).set(g.id, el));
        return;
      }
      case 'arrow': {
        const point = this.toWorld(event);
        const el = this.elements().get(g.id);
        if (!el) return;
        const [start] = arrowEnds(el);
        if (!g.moved && Math.hypot(point.x - start.x, point.y - start.y) * this.view().zoom < 4) {
          return;
        }
        g.moved = true;
        const over = this.fastenableAt(point);
        const to = over && over.id !== el.data.from ? over.id : undefined;
        const next = arrowElement(g.id, start, point, { ...el.data, to }, el.z);
        this.setElements(new Map(this.elements()).set(g.id, next));
        return;
      }
      case 'move': {
        const point = this.toWorld(event);
        const dx = point.x - g.start.x;
        const dy = point.y - g.start.y;
        if (!g.moved && Math.hypot(dx, dy) * this.view().zoom < 3) return;
        g.moved = true;
        const next = new Map(this.elements());
        for (const [id, origin] of g.origins) {
          const el = next.get(id);
          if (el) next.set(id, { ...el, x: round(origin.x + dx), y: round(origin.y + dy) });
        }
        this.setElements(next);
        return;
      }
      case 'resize': {
        const point = this.toWorld(event);
        g.moved = true;
        const isText = g.element.type === 'text';
        const corner = g.handle.length === 2;
        const rect = resizeRect(
          g.rect,
          g.handle,
          point.x - g.start.x,
          point.y - g.start.y,
          // Text keeps its proportions when scaled from a corner.
          event.shiftKey || (isText && corner),
        );
        this.updateElement(
          g.id,
          isText && corner
            ? scaleText(g.element, rect)
            : g.element.type === 'draw'
              ? scaleStroke(g.element, rect)
              : rect,
        );
        return;
      }
      case 'marquee': {
        const rect = rectFromPoints(g.start, this.toWorld(event));
        this.marquee.set(rect);
        const hit = new Set(g.base);
        for (const el of this.elements().values()) {
          if (intersects(el, rect)) hit.add(el.id);
        }
        this.selection.set(hit);
        return;
      }
    }
  }

  onPointerUp(event: PointerEvent) {
    this.pointers.delete(event.pointerId);
    const g = this.gesture;
    if (g?.kind === 'drag' && g.moved) this.markDirty(g.noteId);
    if (g?.kind === 'create') this.finishCreate(g);
    if (g?.kind === 'stroke') this.recordChange(g.before);
    if (g?.kind === 'arrow') this.finishArrow(g);
    if (g?.kind === 'resize' && g.moved && g.element.type === 'text') this.fitTextHeight(g.id);
    if ((g?.kind === 'move' || g?.kind === 'resize') && g.moved) this.recordChange(g.before);
    if (g?.kind === 'marquee') this.marquee.set(null);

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

  // Double-clicking a shape or text edits its text; empty canvas gets a new
  // text box. Pointer capture sends the event to the viewport, so what was
  // clicked is worked out from the position, not the event target.
  onBackgroundDoubleClick(event: MouseEvent) {
    if (this.tool() !== 'select') return;
    const under = document.elementsFromPoint?.(event.clientX, event.clientY) ?? [];
    if (under.some((node) => node.closest?.('.canvas-card, .canvas-editor-frame'))) return;
    const point = this.toWorld(event);
    const hit = this.elementAt(point);
    if (hit) this.startEditing(hit.id);
    else this.addText(point);
  }

  // The topmost element whose shape contains the point (for double-click:
  // inside an empty shape still means that shape).
  elementAt(point: Point): CanvasElement | null {
    const tolerance = HIT_PX / this.view().zoom;
    return this.topmost((el) => containsPoint(el, point, tolerance));
  }

  // The topmost element the pointer is on, by its real outline.
  hitAt(point: Point): CanvasElement | null {
    const tolerance = HIT_PX / this.view().zoom;
    return this.topmost((el) => hitElement(el, point, tolerance));
  }

  private topmost(test: (el: CanvasElement) => boolean): CanvasElement | null {
    const elements = this.sortedElements();
    for (let i = elements.length - 1; i >= 0; i--) {
      if (test(elements[i])) return elements[i];
    }
    return null;
  }

  private inSelectedFrame(point: Point): boolean {
    return this.selectedElements().some(
      (el) =>
        point.x >= el.x &&
        point.x <= el.x + el.width &&
        point.y >= el.y &&
        point.y <= el.y + el.height,
    );
  }

  private updateHover(event: PointerEvent) {
    if (this.tool() !== 'select' || event.pointerType === 'touch') {
      if (this.hovering()) this.hovering.set(false);
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target?.closest?.('.canvas-card, .canvas-handle')) {
      if (this.hovering()) this.hovering.set(false);
      return;
    }
    const point = this.toWorld(event);
    const over = this.inSelectedFrame(point) || this.hitAt(point) !== null;
    if (over !== this.hovering()) this.hovering.set(over);
  }

  bringToFront(noteId: number) {
    this.activeNoteId.set(noteId);
    this.zOrder.update((order) => new Map(order).set(noteId, ++this.zCounter));
  }

  zIndex(noteId: number): number {
    return this.zOrder().get(noteId) ?? 0;
  }

  // ---- Keyboard ----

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
    event.stopPropagation();
    const p = this.position(note.id);
    this.setPosition(note.id, { x: p.x + d.x, y: p.y + d.y });
    this.markDirty(note.id);
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    // A focused card moves with the arrow keys (it stops those itself);
    // every other shortcut still works while a card has focus.

    const mod = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();

    if (event.key === ' ' && !mod) {
      if (!this.spaceHeld()) this.spaceHeld.set(true);
      event.preventDefault();
      return;
    }
    if (mod && key === 'z') {
      event.preventDefault();
      if (event.shiftKey) this.redo();
      else this.undo();
      return;
    }
    if (mod && key === 'y') {
      event.preventDefault();
      this.redo();
      return;
    }
    if (mod && key === 'a') {
      event.preventDefault();
      this.selection.set(new Set(this.elements().keys()));
      return;
    }
    if (mod && key === 'd') {
      event.preventDefault();
      this.duplicate();
      return;
    }
    if (mod && key === 'c') {
      if (this.selection().size === 0) return;
      this.clipboard = this.selectedElements();
      this.pasteCount = 0;
      return;
    }
    if (mod && key === 'v') {
      if (this.clipboard.length === 0) return;
      event.preventDefault();
      this.pasteCount++;
      this.insertCopies(this.clipboard, PASTE_OFFSET * this.pasteCount);
      return;
    }
    if (mod || event.altKey) return;

    if (event.key === 'Escape') {
      this.selection.set(new Set());
      this.tool.set('select');
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (this.selection().size === 0) return;
      event.preventDefault();
      this.deleteSelection();
      return;
    }
    if (event.key === 'Enter' && this.resizable()) {
      event.preventDefault();
      this.startEditing(this.resizable()!.id);
      return;
    }
    const arrows: Record<string, Point> = {
      ArrowLeft: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 },
      ArrowUp: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 },
    };
    const arrow = arrows[event.key];
    if (arrow && this.selection().size > 0) {
      event.preventDefault();
      const step = event.shiftKey ? 10 : 1;
      this.nudge(arrow.x * step, arrow.y * step);
      return;
    }
    const tool = TOOL_KEYS[key];
    if (tool && !event.shiftKey) this.setTool(tool);
  }

  @HostListener('document:keyup', ['$event'])
  onKeyup(event: KeyboardEvent) {
    if (event.key === ' ') this.spaceHeld.set(false);
  }

  @HostListener('window:blur')
  onBlur() {
    this.spaceHeld.set(false);
  }

  // ---- Tools and actions ----

  setTool(tool: Tool) {
    this.commitEditing();
    this.tool.set(tool);
    if (tool !== 'select') this.selection.set(new Set());
  }

  private penStyleFull(): ElementStyle {
    return { ...this.style(), ...this.penStyle(), strokeStyle: 'solid' };
  }

  undo() {
    this.commitEditing();
    const previous = this.history.undo(this.elements());
    if (previous) this.restore(previous);
  }

  redo() {
    this.commitEditing();
    const next = this.history.redo(this.elements());
    if (next) this.restore(next);
  }

  // From the style panel: restyle the selection, and use it for new elements.
  applyStyle(change: Partial<ElementStyle>) {
    if (this.penPanel()) {
      this.penStyle.update((s) => ({
        stroke: change.stroke ?? s.stroke,
        strokeWidth: change.strokeWidth ?? s.strokeWidth,
      }));
    } else {
      this.style.update((s) => ({ ...s, ...change }));
    }
    const selected = this.selectedElements();
    if (selected.length === 0) return;
    const before = this.elements();
    const next = new Map(before);
    for (const el of selected) {
      const data = { ...el.data, ...change };
      // Picking S/M/L/XL replaces a size made by scaling the text, and a
      // text box grows or shrinks with its text.
      if (change.fontSize) delete data.fontPx;
      const height =
        el.type === 'text' && change.fontSize
          ? round((el.height * fontPxOf(data)) / fontPxOf(el.data))
          : el.height;
      next.set(el.id, { ...el, height, data });
    }
    this.setElements(next);
    this.recordChange(before);
  }

  arrange(where: 'front' | 'back') {
    const selected = [...this.selectedElements()].sort((a, b) => a.z - b.z);
    if (selected.length === 0) return;
    const before = this.elements();
    const others = [...before.values()].filter((e) => !this.selection().has(e.id));
    const start = where === 'front' ? topZ(others) + 1 : bottomZ(others) - selected.length;
    const next = new Map(before);
    selected.forEach((el, i) => next.set(el.id, { ...el, z: start + i }));
    this.setElements(next);
    this.recordChange(before);
  }

  duplicate() {
    const selected = this.selectedElements();
    if (selected.length > 0) this.insertCopies(selected, PASTE_OFFSET);
  }

  deleteSelection() {
    const before = this.elements();
    const next = new Map(before);
    for (const id of this.selection()) next.delete(id);
    if (next.size === before.size) return;
    this.selection.set(new Set());
    this.setElements(next);
    this.recordChange(before);
  }

  startEditing(id: string) {
    const el = this.elements().get(id);
    // Pen strokes have no text.
    if (!el || el.type === 'draw') return;
    if (this.editingId() && this.editingId() !== id) this.commitEditing();
    this.tool.set('select');
    this.selection.set(new Set([id]));
    this.editBefore ??= this.elements();
    this.draftText.set(el.data.text);
    this.editingId.set(id);
  }

  onEditorInput(event: Event) {
    const textarea = event.target as HTMLTextAreaElement;
    this.draftText.set(textarea.value);
    this.autosize(textarea);
  }

  onEditorKeydown(event: KeyboardEvent) {
    event.stopPropagation();
    if (event.key === 'Escape' || (event.key === 'Enter' && (event.metaKey || event.ctrlKey))) {
      event.preventDefault();
      this.commitEditing();
    }
  }

  // Saves the text being edited. Empty text boxes are removed.
  commitEditing() {
    const id = this.editingId();
    if (!id) return;
    const before = this.editBefore ?? this.elements();
    const el = this.elements().get(id);
    const text = this.draftText().replace(/\s+$/, '');
    const height = el?.type === 'text' ? this.textHeight(el, text) : el?.height;
    this.editBefore = null;
    this.editingId.set(null);
    if (!el) return;

    const next = new Map(this.elements());
    if (el.type === 'text' && text.trim() === '') {
      next.delete(id);
      this.selection.update((s) => new Set([...s].filter((x) => x !== id)));
    } else {
      next.set(id, { ...el, height: round(height!), data: { ...el.data, text } });
    }
    this.setElements(next);
    if (!sameElements(before, next)) this.recordChange(before);
  }

  // ---- Zoom controls ----

  zoomBy(factor: number) {
    const rect = this.viewport().nativeElement.getBoundingClientRect();
    const center = { x: rect.width / 2, y: rect.height / 2 };
    this.view.update((v) => zoomAround(v, center, v.zoom * factor));
  }

  // Everything on the board, or only `rects`.
  fit(rects?: Rect[]) {
    const cards: Rect[] = [...this.positions().values()].map((p) => ({
      ...p,
      width: CARD_WIDTH,
      height: CARD_HEIGHT_GUESS,
    }));
    const bounds = boundsOf(rects ?? [...cards, ...this.elements().values()]);
    const rect = this.viewport().nativeElement.getBoundingClientRect();
    if (!bounds || rect.width === 0) {
      this.view.set({ x: 0, y: 0, zoom: 1 });
      return;
    }
    const pad = 40;
    const zoom = clamp(
      Math.min(
        (rect.width - pad * 2) / Math.max(bounds.width, 1),
        (rect.height - pad * 2) / Math.max(bounds.height, 1),
      ),
      MIN_ZOOM,
      1,
    );
    this.view.set({
      zoom,
      x: (rect.width - bounds.width * zoom) / 2 - bounds.x * zoom,
      y: (rect.height - bounds.height * zoom) / 2 - bounds.y * zoom,
    });
  }

  // ---- Element changes ----

  private addText(point: { x: number; y: number }) {
    const before = this.elements();
    const style = this.style();
    const lineHeight = Math.round(FONT_PX[style.fontSize] * 1.4);
    const el = createElement(
      'text',
      { x: point.x, y: point.y - lineHeight / 2, width: DEFAULT_TEXT_WIDTH, height: lineHeight },
      style,
      topZ(before.values()) + 1,
    );
    this.setElements(new Map(before).set(el.id, el));
    this.editBefore = before;
    this.startEditing(el.id);
  }

  // A click without dragging makes a shape of the default size there.
  private finishCreate(g: Extract<Gesture, { kind: 'create' }>) {
    const el = this.elements().get(g.id);
    if (!el) return;
    if (!g.moved || el.width < 4 || el.height < 4) {
      this.updateElement(g.id, {
        x: g.start.x - DEFAULT_SHAPE_SIZE.width / 2,
        y: g.start.y - DEFAULT_SHAPE_SIZE.height / 2,
        ...DEFAULT_SHAPE_SIZE,
      });
    }
    this.tool.set('select');
    this.recordChange(g.before);
  }

  // A click without dragging makes no arrow.
  private finishArrow(g: Extract<Gesture, { kind: 'arrow' }>) {
    this.tool.set('select');
    if (!g.moved) {
      this.setElements(g.before);
      return;
    }
    this.selection.set(new Set([g.id]));
    this.recordChange(g.before);
  }

  // The topmost element an arrow's end can be fastened to.
  private fastenableAt(point: Point): CanvasElement | null {
    const tolerance = HIT_PX / this.view().zoom;
    return this.topmost((el) => el.type !== 'arrow' && containsPoint(el, point, tolerance));
  }

  private insertCopies(source: CanvasElement[], offset: number) {
    const before = this.elements();
    const copies = cloneElements(source, { x: offset, y: offset }, topZ(before.values()));
    const next = new Map(before);
    for (const el of copies) next.set(el.id, el);
    this.setElements(next);
    this.selection.set(new Set(copies.map((c) => c.id)));
    this.recordChange(before);
  }

  private nudge(dx: number, dy: number) {
    const before = this.elements();
    const next = new Map(before);
    for (const el of this.selectedElements()) {
      next.set(el.id, { ...el, x: round(el.x + dx), y: round(el.y + dy) });
    }
    this.setElements(next);
    this.recordChange(before);
  }

  private updateElement(id: string, change: Partial<CanvasElement>) {
    const el = this.elements().get(id);
    if (!el) return;
    this.setElements(new Map(this.elements()).set(id, { ...el, ...change }));
  }

  // Every change to the drawings goes through here, so arrows follow what
  // they are fastened to.
  private setElements(next: Snapshot) {
    this.elements.set(routeArrows(next) as Map<string, CanvasElement>);
  }

  private restore(snapshot: Snapshot) {
    this.setElements(new Map(snapshot));
    this.selection.update((s) => new Set([...s].filter((id) => snapshot.has(id))));
    this.historyVersion.update((v) => v + 1);
    this.scheduleElementSave();
  }

  private recordChange(before: Snapshot) {
    this.history.record(before);
    this.historyVersion.update((v) => v + 1);
    this.scheduleElementSave();
  }

  // After a text box gets narrower or wider, its height follows the wrapped text.
  private fitTextHeight(id: string) {
    const root = this.viewport().nativeElement;
    const text = root.querySelector<HTMLElement>(`.canvas-el[data-id="${id}"] .canvas-el-text`);
    const el = this.elements().get(id);
    if (!text || !el || text.offsetHeight === 0) return;
    const height = Math.max(text.offsetHeight, this.fontPx(el) * LINE_HEIGHT);
    if (Math.abs(height - el.height) > 0.5) this.updateElement(id, { height: round(height) });
  }

  // The text's height at its width: measured from the editor while editing.
  private textHeight(el: CanvasElement, text: string): number {
    const lineHeight = fontPxOf(el.data) * LINE_HEIGHT;
    const editor = this.editor()?.nativeElement;
    const measured = editor && this.editingId() === el.id ? editor.scrollHeight : 0;
    const lines = Math.max(1, text.split('\n').length) * lineHeight;
    return Math.max(measured, lines, lineHeight);
  }

  private autosize(textarea: HTMLTextAreaElement) {
    textarea.style.height = 'auto';
    textarea.style.height = `${textarea.scrollHeight}px`;
  }

  // ---- Persistence ----

  // Once cards and drawings are in: to what was drawn since the user last
  // looked (e.g. a map an AI drew), else back to where they left this board,
  // or, the first time, fit everything on screen.
  private showInitialView() {
    if (!this.layoutDone || !this.elementsDone || this.viewReady) return;
    const boardId = this.boardId();
    const saved = readView(boardId);
    setTimeout(() => {
      if (boardId !== this.boardId()) return; // the board changed meanwhile
      const fresh =
        saved?.seenZ === undefined
          ? []
          : [...this.elements().values()].filter((el) => el.z > saved.seenZ!);
      if (fresh.length > 0) this.fit(fresh);
      else if (saved) this.view.set({ x: saved.x, y: saved.y, zoom: saved.zoom });
      else this.fit();
      this.viewBoardId = boardId;
      this.viewReady = true;
    });
  }

  private saveView() {
    clearTimeout(this.viewSaveTimer);
    if (!this.viewReady || this.viewBoardId === null) return;
    writeView(this.viewBoardId, untracked(this.view), topZ(untracked(this.elements).values()));
  }

  private loadLayout(boardId: number) {
    this.loaded.set(false);
    this.api.getLayout(boardId).subscribe({
      next: (layout) => {
        this.savedPositions = new Map(layout.map((p) => [p.noteId, { x: p.x, y: p.y }]));
        this.placeUnplaced(this.notes(), this.savedPositions);
        this.loaded.set(true);
        this.layoutDone = true;
        this.showInitialView();
      },
      error: () => {
        this.positions.set(layoutUnplaced(this.notes(), new Map()));
        this.loaded.set(true);
        this.saveState.set('error');
        this.layoutDone = true;
        this.showInitialView();
      },
    });
  }

  private loadElements(boardId: number) {
    this.elementsLoaded = false;
    this.history.clear();
    this.historyVersion.update((v) => v + 1);
    this.api.getElements(boardId).subscribe({
      next: (elements) => {
        const map = new Map(elements.map((el) => [el.id, withDefaults(el)]));
        this.savedElements = map;
        this.setElements(map);
        this.elementsLoaded = true;
        this.elementsDone = true;
        this.showInitialView();
      },
      // Without the saved drawings, saving could only lose them: stay unsaved.
      error: () => {
        this.saveState.set('error');
        this.elementsDone = true;
        this.showInitialView();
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

  private scheduleElementSave() {
    clearTimeout(this.elementSaveTimer);
    this.elementSaveTimer = setTimeout(() => this.flushElements(), SAVE_DELAY_MS);
  }

  // Sends what changed since the server last accepted the drawings. One
  // save at a time; changes made meanwhile go in the next one.
  private flushElements() {
    clearTimeout(this.elementSaveTimer);
    if (!this.elementsLoaded) return;
    if (this.elementSaveInFlight) {
      this.elementSaveQueued = true;
      return;
    }
    const snapshot = this.elements();
    const { upserts, deletes } = diffElements(this.savedElements, snapshot);
    if (upserts.length === 0 && deletes.length === 0) return;

    this.elementSaveInFlight = true;
    this.saveState.set('saving');
    this.api.saveElements(this.boardId(), upserts, deletes).subscribe({
      next: () => {
        this.savedElements = snapshot;
        this.elementSaveInFlight = false;
        this.saveState.set('saved');
        if (this.elementSaveQueued) {
          this.elementSaveQueued = false;
          this.flushElements();
        }
      },
      error: () => {
        // The changes stay unsaved; the next change tries again.
        this.elementSaveInFlight = false;
        this.elementSaveQueued = false;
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

  private toWorld(event: { clientX: number; clientY: number }): Point {
    const local = this.toLocal({ x: event.clientX, y: event.clientY });
    const v = this.view();
    return { x: round((local.x - v.x) / v.zoom), y: round((local.y - v.y) / v.zoom) };
  }
}

const VIEW_KEY = (boardId: number) => `canvasView:${boardId}`;

function readView(boardId: number): (View & { seenZ?: number }) | null {
  try {
    const raw = localStorage.getItem(VIEW_KEY(boardId));
    const v = raw ? JSON.parse(raw) : null;
    const valid =
      v &&
      [v.x, v.y, v.zoom].every((n) => typeof n === 'number' && Number.isFinite(n)) &&
      v.zoom >= MIN_ZOOM &&
      v.zoom <= MAX_ZOOM;
    if (!valid) return null;
    return { x: v.x, y: v.y, zoom: v.zoom, seenZ: Number.isFinite(v.seenZ) ? v.seenZ : undefined };
  } catch {
    return null;
  }
}

// seenZ: the highest drawing when the user last looked; anything above it is new.
function writeView(boardId: number, view: View, seenZ: number) {
  try {
    const round2 = (n: number) => Math.round(n * 100) / 100;
    localStorage.setItem(
      VIEW_KEY(boardId),
      JSON.stringify({ x: round2(view.x), y: round2(view.y), zoom: round2(view.zoom), seenZ }),
    );
  } catch {
    // Remembering the view is a convenience only.
  }
}

function isDrawingTool(tool: Tool): boolean {
  return (
    tool === 'text' || tool === 'draw' || tool === 'arrow' || SHAPES.includes(tool as ElementType)
  );
}

function sameElements(a: Snapshot, b: Snapshot): boolean {
  if (a.size !== b.size) return false;
  for (const [id, el] of a) if (b.get(id) !== el) return false;
  return true;
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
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
