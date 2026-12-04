import {
  Component,
  ElementRef,
  HostListener,
  OnInit,
  afterEveryRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { environment } from '../../environments/environment';
import { BibleReference, Note } from '../notes/notes-api';
import { NoteEditor } from '../notes/note-editor';
import { Layout } from '../layout/layout';
import { LoadError } from '../layout/load-error';

interface Verse {
  verse: number;
  text: string;
}

interface Chapter {
  reference: string;
  book: string;
  chapter: number;
  translation: string;
  copyright: string;
  verses: Verse[];
}

interface Highlight {
  id: number;
  color: string;
  book: string;
  chapter: number;
  startVerse: number;
  endVerse: number;
}

export type PenColor = 'yellow' | 'green' | 'blue' | 'pink' | 'purple';
type PenTool = PenColor | 'erase';

export const PEN_COLORS: PenColor[] = ['yellow', 'green', 'blue', 'pink', 'purple'];
const FONT_SIZES = [16, 18, 20, 22, 24, 28, 32];
const DEFAULT_FONT_SIZE = 20;
const FONT_KEY = 'readerFontSize';
const PEN_KEY = 'readerPen';
const POSITIONS_KEY = 'readerPositions';
const MAX_POSITIONS = 60;

function readNumber(key: string, fallback: number): number {
  try {
    const n = Number(localStorage.getItem(key));
    return Number.isFinite(n) && n > 0 ? n : fallback;
  } catch {
    return fallback;
  }
}

function readPositions(): Record<string, number> {
  try {
    const value = JSON.parse(localStorage.getItem(POSITIONS_KEY) ?? '{}');
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

interface ChapterProgress {
  book: string;
  chapter: number;
  readAt: string;
}

@Component({
  selector: 'app-reader',
  imports: [NoteEditor, LoadError],
  templateUrl: './reader.html',
  styleUrl: './reader.css',
  host: {
    // The side buttons sit just right of the desktop sidebar.
    '[style.--sidebar-w]': "layout.sidebarCollapsed() ? '4rem' : '14rem'",
  },
})
export class Reader implements OnInit {
  protected layout = inject(Layout);
  private http = inject(HttpClient);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  chapter = signal<Chapter | null>(null);
  highlights = signal<Highlight[]>([]);
  notes = signal<Note[]>([]);
  error = signal('');
  // The chapter itself could not be loaded (not a failed save).
  loadFailed = signal(false);
  private at: { book: string; chapter: string } | null = null;
  translation = signal('kjv');
  translationOpen = signal(false);
  highlightVerse = signal<number | null>(null);
  selectedNote = signal<Note | null>(null);
  selectedHighlight = signal<Highlight | null>(null);
  chapterRead = signal(false);
  totalChapters = signal(0);

  writingNote = signal(false);
  editingSelectedNote = signal(false);

  // ---- Notes in the margin (wide screens) ----
  // The chapter's notes in verse order, each beside the verse it starts at.
  marginNotes = computed(() =>
    this.notes()
      .filter((n) => n.startVerse !== null && n.endVerse !== null)
      .sort((a, b) => a.startVerse! - b.startVerse! || a.id - b.id),
  );
  notePositions = signal<Partial<Record<number, number>>>({});
  notesHeight = signal(0);
  // The note being pointed at, and its verses lit up with it.
  hoveredNote = signal<number | null>(null);
  private versesEl = viewChild<ElementRef<HTMLElement>>('versesEl');
  private notesEl = viewChild<ElementRef<HTMLElement>>('notesEl');
  private placeNotes = afterEveryRender(() => this.layoutNotes());
  // Text wraps differently when the window or text size changes.
  private watchVerses = effect((onCleanup) => {
    const el = this.versesEl()?.nativeElement;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => this.layoutNotes());
    observer.observe(el);
    onCleanup(() => observer.disconnect());
  });

  // ---- Text size, remembered between visits ----
  readonly fontSizes = FONT_SIZES;
  fontSize = signal(readNumber(FONT_KEY, DEFAULT_FONT_SIZE));

  // ---- Highlight pen (desktop): drag over verses to mark them ----
  readonly penColors = PEN_COLORS;
  penOn = signal(false);
  pen = signal<PenTool>(readPenTool());
  // Verses being painted right now (start and end may be in any order).
  private paint = signal<{ start: number; end: number } | null>(null);
  // After painting: offer to keep it as a highlight or add a note.
  justMarked = signal<{ start: number; end: number; color: PenColor } | null>(null);

  // The selected verses as a reference for a new note.
  menuReference = computed<BibleReference | null>(() => {
    const sel = this.menuVerses();
    const ch = this.chapter();
    return sel && ch
      ? { book: ch.book, chapter: ch.chapter, startVerse: sel.start, endVerse: sel.end }
      : null;
  });

  private dragging = signal(false);
  private dragStart = signal<number | null>(null);
  private dragEnd = signal<number | null>(null);
  tapStart = signal<number | null>(null);
  menuVerses = signal<{ start: number; end: number } | null>(null);

  setFontSize(size: number) {
    const next = Math.min(FONT_SIZES[FONT_SIZES.length - 1], Math.max(FONT_SIZES[0], size));
    this.fontSize.set(next);
    try {
      localStorage.setItem(FONT_KEY, String(next));
    } catch {
      // Remembering the size is a convenience only.
    }
  }

  smallerText() {
    const smaller = [...FONT_SIZES].reverse().find((s) => s < this.fontSize());
    if (smaller) this.setFontSize(smaller);
  }

  largerText() {
    const larger = FONT_SIZES.find((s) => s > this.fontSize());
    if (larger) this.setFontSize(larger);
  }

  togglePen() {
    this.penOn.update((on) => !on);
    this.clearSelection();
    this.selectedNote.set(null);
    this.selectedHighlight.set(null);
    this.justMarked.set(null);
  }

  choosePen(tool: PenTool) {
    this.pen.set(tool);
    this.penOn.set(true);
    try {
      localStorage.setItem(PEN_KEY, tool);
    } catch {
      // Remembering the pen is a convenience only.
    }
  }

  ngOnInit() {
    this.route.params.subscribe((params) => {
      this.load(params['book'], params['chapter']);
    });

    this.route.queryParams.subscribe((q) => {
      this.highlightVerse.set(q['verse'] ? Number(q['verse']) : null);
    });
  }

  load(book: string, chapter: string) {
    this.at = { book, chapter };
    this.error.set('');
    this.loadFailed.set(false);

    this.http
      .get<Chapter>(
        `${environment.apiUrl}/api/bible/${book}/${chapter}?translation=${this.translation()}`,
      )
      .subscribe({
        next: (data) => {
          const sameChapter =
            this.chapter()?.book === data.book && this.chapter()?.chapter === data.chapter;
          this.chapter.set(data);
          if (this.highlightVerse()) {
            this.scrollToVerse();
          } else if (!sameChapter) {
            // Back where you left this chapter, or at the top the first time.
            const saved = readPositions()[`${data.book}.${data.chapter}`];
            if (saved && saved > 1) this.scrollToVerse(saved, 'start', 'auto');
            else window.scrollTo({ top: 0 });
          }
          localStorage.setItem(
            'lastRead',
            JSON.stringify({ book: data.book, chapter: data.chapter }),
          );
        },
        error: () => this.loadFailed.set(true),
      });

    this.http
      .get<Highlight[]>(`${environment.apiUrl}/api/highlights?book=${book}&chapter=${chapter}`)
      .subscribe((data) => this.highlights.set(data));

    this.http
      .get<Note[]>(`${environment.apiUrl}/api/notes?book=${book}&chapter=${chapter}`)
      .subscribe((data) => this.notes.set(data));

    this.http
      .get<ChapterProgress[]>(`${environment.apiUrl}/api/readingprogress`)
      .subscribe((data) => {
        const read = data.some((p) => p.book === book && p.chapter === Number(chapter));
        this.chapterRead.set(read);
      });

    this.http
      .get<number[]>(`${environment.apiUrl}/api/bible/books/${book}/chapters?translation=kjv`)
      .subscribe((chapters) => this.totalChapters.set(chapters.length));
  }

  reload() {
    if (this.at) this.load(this.at.book, this.at.chapter);
  }

  toggleRead() {
    const ch = this.chapter();
    if (!ch) return;

    this.http
      .post<{ isRead: boolean }>(`${environment.apiUrl}/api/readingprogress/toggle`, {
        book: ch.book,
        chapter: ch.chapter,
      })
      .subscribe((res) => this.chapterRead.set(res.isRead));
  }

  startDrag(verse: number) {
    if (this.penOn()) return;
    this.dragging.set(true);
    this.dragStart.set(verse);
    this.dragEnd.set(verse);
    this.menuVerses.set(null);
    this.writingNote.set(false);
    this.selectedNote.set(null);
    this.editingSelectedNote.set(false);
    this.selectedHighlight.set(null);
  }

  extendDrag(verse: number) {
    if (this.dragging()) {
      this.dragEnd.set(verse);
    }
  }

  endDrag() {
    if (!this.dragging()) return;
    this.dragging.set(false);
    const start = this.dragStart();
    const end = this.dragEnd();
    if (start === null || end === null) return;

    if (start === end) {
      const note = this.noteForVerse(start);
      if (note) {
        this.selectedNote.set(note);
        this.clearSelection();
        return;
      }
      const hl = this.highlights().find((h) => start >= h.startVerse && start <= h.endVerse);
      if (hl) {
        this.selectedHighlight.set(hl);
        this.clearSelection();
        return;
      }
    }

    this.menuVerses.set({ start: Math.min(start, end), end: Math.max(start, end) });
  }

  // Mobile: tap first verse, tap last verse to select a range.
  onVerseTap(verse: number) {
    if (this.penOn()) return; // the pen handles clicks itself
    if (this.tapStart() === null) {
      // First tap on a verse with a note → open note
      const note = this.noteForVerse(verse);
      if (note) {
        this.selectedHighlight.set(null);
        this.selectedNote.set(note);
        return;
      }
      // First tap on a highlighted verse (no note) → open highlight
      const hl = this.highlights().find((h) => verse >= h.startVerse && verse <= h.endVerse);
      if (hl) {
        this.selectedNote.set(null);
        this.selectedHighlight.set(hl);
        return;
      }
    }

    const start = this.tapStart();
    if (start === null) {
      this.tapStart.set(verse);
      this.dragStart.set(verse);
      this.dragEnd.set(verse);
      this.menuVerses.set(null);
      this.selectedNote.set(null);
      this.selectedHighlight.set(null);
    } else {
      this.menuVerses.set({ start: Math.min(start, verse), end: Math.max(start, verse) });
      this.tapStart.set(null);
    }
  }

  inDragRange(verse: number): boolean {
    const start = this.dragStart();
    const end = this.dragEnd();
    if (start === null || end === null) return false;
    return verse >= Math.min(start, end) && verse <= Math.max(start, end);
  }

  noteForVerse(verse: number): Note | null {
    return this.notes().find((n) => verse >= n.startVerse! && verse <= n.endVerse!) ?? null;
  }

  clearSelection() {
    this.menuVerses.set(null);
    this.dragStart.set(null);
    this.dragEnd.set(null);
    this.tapStart.set(null);
    this.writingNote.set(false);
  }

  @HostListener('document:mousedown', ['$event'])
  onDocumentClick(event: MouseEvent) {
    const target = event.target as HTMLElement;

    if (!target.closest('.translation-dropdown')) {
      this.translationOpen.set(false);
    }
  }

  createHighlight() {
    const sel = this.menuVerses();
    const ch = this.chapter();
    if (!sel || !ch) return;

    this.http
      .post(`${environment.apiUrl}/api/highlights`, {
        color: this.pen() === 'erase' ? 'yellow' : this.pen(),
        book: ch.book,
        chapter: ch.chapter,
        startVerse: sel.start,
        endVerse: sel.end,
      })
      .subscribe(() => {
        this.load(ch.book, String(ch.chapter));
        this.clearSelection();
      });
  }

  startNote() {
    this.writingNote.set(true);
  }

  onNoteSaved() {
    const ch = this.chapter();
    if (ch) this.load(ch.book, String(ch.chapter));
    this.clearSelection();
    this.selectedNote.set(null);
    this.editingSelectedNote.set(false);
  }

  closeNote() {
    this.selectedNote.set(null);
    this.editingSelectedNote.set(false);
  }

  deleteNote() {
    const note = this.selectedNote();
    const ch = this.chapter();
    if (!note || !ch) return;

    this.http.delete(`${environment.apiUrl}/api/notes/${note.id}`).subscribe(() => {
      this.load(ch.book, String(ch.chapter));
      this.selectedNote.set(null);
    });
  }

  deleteHighlight() {
    const hl = this.selectedHighlight();
    const ch = this.chapter();
    if (!hl || !ch) return;

    this.http.delete(`${environment.apiUrl}/api/highlights/${hl.id}`).subscribe(() => {
      this.load(ch.book, String(ch.chapter));
      this.selectedHighlight.set(null);
    });
  }

  changeTranslation(value: string) {
    this.translation.set(value);
    const c = this.chapter();
    if (c) {
      this.load(c.book, String(c.chapter));
    }
  }

  selectTranslation(value: string) {
    this.translationOpen.set(false);
    this.changeTranslation(value);
  }

  goToChapter(chapter: number) {
    const ch = this.chapter();
    if (ch) {
      this.router.navigate(['/reader', ch.book, chapter]);
    }
  }

  backToBook(book: string) {
    this.router.navigate(['/reader', book]);
  }

  // ← and → change chapter, unless the user is typing or a menu is open.
  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && (this.penOn() || this.justMarked())) {
      if (this.justMarked()) this.justMarked.set(null);
      else this.penOn.set(false);
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (this.menuVerses() || this.selectedNote() || this.selectedHighlight() || this.justMarked())
      return;

    const ch = this.chapter();
    if (!ch) return;
    if (event.key === 'ArrowLeft' && this.hasPrev()) {
      event.preventDefault();
      this.goToChapter(ch.chapter - 1);
    } else if (event.key === 'ArrowRight' && this.hasNext()) {
      event.preventDefault();
      this.goToChapter(ch.chapter + 1);
    }
  }

  hasPrev(): boolean {
    const ch = this.chapter();
    return !!ch && ch.chapter > 1;
  }

  hasNext(): boolean {
    const ch = this.chapter();
    return !!ch && ch.chapter < this.totalChapters();
  }

  private scrollToVerse(
    verse = this.highlightVerse(),
    block: ScrollLogicalPosition = 'center',
    behavior: ScrollBehavior = 'smooth',
  ) {
    if (!verse) return;
    setTimeout(() => {
      document.getElementById('v' + verse)?.scrollIntoView({ behavior, block });
    });
  }

  // ---- Remembering where you were in each chapter ----

  private positionTimer: ReturnType<typeof setTimeout> | undefined;

  @HostListener('window:scroll')
  onScroll() {
    clearTimeout(this.positionTimer);
    this.positionTimer = setTimeout(() => this.savePosition(), 300);
  }

  // The first verse at the top of the screen, per chapter.
  private savePosition() {
    const ch = this.chapter();
    if (!ch) return;
    const top = ch.verses.find((v) => {
      const el = document.getElementById('v' + v.verse);
      return el && el.getBoundingClientRect().bottom > 96;
    });
    if (!top) return;
    try {
      const positions = readPositions();
      const key = `${ch.book}.${ch.chapter}`;
      delete positions[key];
      positions[key] = top.verse;
      const keys = Object.keys(positions);
      for (const old of keys.slice(0, Math.max(0, keys.length - MAX_POSITIONS)))
        delete positions[old];
      localStorage.setItem(POSITIONS_KEY, JSON.stringify(positions));
    } catch {
      // Remembering the place is a convenience only.
    }
  }

  // ---- Highlight pen ----

  onPenDown(event: MouseEvent, verse: number) {
    if (event.button !== 0) return;
    event.preventDefault(); // no text selection while painting
    this.justMarked.set(null);
    this.paint.set({ start: verse, end: verse });
  }

  onPenOver(verse: number) {
    const p = this.paint();
    if (p) this.paint.set({ ...p, end: verse });
  }

  @HostListener('document:mouseup')
  onPenUp() {
    const p = this.paint();
    const ch = this.chapter();
    this.paint.set(null);
    if (!p || !ch) return;

    const start = Math.min(p.start, p.end);
    const end = Math.max(p.start, p.end);
    const tool = this.pen();
    if (tool === 'erase') {
      this.erase(start, end);
      return;
    }

    // Shown at once; the saved highlight replaces this stand-in.
    const temp: Highlight = {
      id: -Date.now(),
      color: tool,
      book: ch.book,
      chapter: ch.chapter,
      startVerse: start,
      endVerse: end,
    };
    this.highlights.update((list) => [...list, temp]);
    this.justMarked.set({ start, end, color: tool });
    this.http
      .post<Highlight>(`${environment.apiUrl}/api/highlights`, {
        color: tool,
        book: ch.book,
        chapter: ch.chapter,
        startVerse: start,
        endVerse: end,
      })
      .subscribe({
        next: (saved) =>
          this.highlights.update((list) => list.map((h) => (h.id === temp.id ? saved : h))),
        error: () => {
          this.highlights.update((list) => list.filter((h) => h.id !== temp.id));
          this.justMarked.set(null);
          this.error.set("Couldn't save the highlight.");
        },
      });
  }

  // Removes every highlight that touches the painted verses.
  private erase(start: number, end: number) {
    const hit = this.highlights().filter((h) => h.endVerse >= start && h.startVerse <= end);
    if (hit.length === 0) return;
    this.highlights.update((list) => list.filter((h) => !hit.includes(h)));
    for (const h of hit.filter((x) => x.id > 0)) {
      this.http.delete(`${environment.apiUrl}/api/highlights/${h.id}`).subscribe({
        error: () => this.highlights.update((list) => [...list, h]),
      });
    }
  }

  // After painting: write a note on the same verses.
  noteOnMarked() {
    const marked = this.justMarked();
    if (!marked) return;
    this.justMarked.set(null);
    this.menuVerses.set({ start: marked.start, end: marked.end });
    this.writingNote.set(true);
  }

  // After painting: take the highlight back.
  undoMarked() {
    const marked = this.justMarked();
    if (!marked) return;
    this.justMarked.set(null);
    const h = [...this.highlights()]
      .reverse()
      .find(
        (x) =>
          x.startVerse === marked.start && x.endVerse === marked.end && x.color === marked.color,
      );
    if (!h) return;
    this.highlights.update((list) => list.filter((x) => x !== h));
    if (h.id > 0) this.http.delete(`${environment.apiUrl}/api/highlights/${h.id}`).subscribe();
  }

  // The colour a verse is shown in: being painted, selected, noted or highlighted.
  verseColor(verse: number): string | null {
    const p = this.paint();
    if (p && verse >= Math.min(p.start, p.end) && verse <= Math.max(p.start, p.end)) {
      return this.pen() === 'erase' ? 'var(--hl-erase)' : `var(--hl-${this.pen()})`;
    }
    if (this.inDragRange(verse)) return 'var(--hl-select)';
    if (this.noteForVerse(verse)) return 'var(--hl-note)';
    // The most recent highlight wins where they overlap.
    const match = [...this.highlights()]
      .reverse()
      .find((h) => verse >= h.startVerse && verse <= h.endVerse);
    return match ? highlightColor(match.color) : null;
  }

  // "v. 16" or "vv. 16–17".
  verseLabel(note: Note): string {
    return note.startVerse === note.endVerse
      ? `v. ${note.startVerse}`
      : `vv. ${note.startVerse}–${note.endVerse}`;
  }

  inHoveredNote(verse: number): boolean {
    const id = this.hoveredNote();
    const note = id === null ? null : this.notes().find((n) => n.id === id);
    return !!note && verse >= note.startVerse! && verse <= note.endVerse!;
  }

  hoverVerse(verse: number | null) {
    this.hoveredNote.set(verse === null ? null : (this.noteForVerse(verse)?.id ?? null));
  }

  openMarginNote(note: Note) {
    this.clearSelection();
    this.selectedHighlight.set(null);
    this.justMarked.set(null);
    this.editingSelectedNote.set(false);
    this.selectedNote.set(note);
  }

  // Each margin note goes level with its first verse, or just below the note
  // before it when they would overlap. Only while the margin is shown.
  private layoutNotes() {
    const aside = this.notesEl()?.nativeElement;
    const verses = this.versesEl()?.nativeElement;
    if (!aside || !verses || getComputedStyle(aside).display === 'none') return;

    const base = aside.getBoundingClientRect().top;
    const positions: Record<number, number> = {};
    let bottom = 0;
    for (const card of Array.from(aside.querySelectorAll<HTMLElement>('.margin-note'))) {
      const verse = verses.querySelector<HTMLElement>(`#v${card.dataset['verse']}`);
      const wanted = verse ? verse.getBoundingClientRect().top - base : bottom;
      const top = Math.round(Math.max(wanted, bottom));
      positions[Number(card.dataset['id'])] = top;
      bottom = top + card.offsetHeight + 12;
    }

    const current = this.notePositions();
    const keys = Object.keys(positions);
    if (
      keys.length !== Object.keys(current).length ||
      keys.some((k) => current[Number(k)] !== positions[Number(k)])
    ) {
      this.notePositions.set(positions);
    }
    if (bottom !== this.notesHeight()) this.notesHeight.set(bottom);
  }

  // The book's name for the back link ("John" from "John 3").
  bookTitle(reference: string): string {
    return reference.replace(/\s+\d+$/, '');
  }
}

function readPenTool(): PenTool {
  try {
    const saved = localStorage.getItem(PEN_KEY);
    return saved === 'erase' || PEN_COLORS.includes(saved as PenColor)
      ? (saved as PenTool)
      : 'yellow';
  } catch {
    return 'yellow';
  }
}

// Named pen colours follow light and dark mode; older highlights saved a
// fixed colour, shown as yellow.
export function highlightColor(color: string): string {
  return PEN_COLORS.includes(color as PenColor) ? `var(--hl-${color})` : 'var(--hl-yellow)';
}
