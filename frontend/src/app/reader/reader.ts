import { Component, inject, signal, computed, OnInit, HostListener } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { environment } from '../../environments/environment';
import { BibleReference, Note } from '../notes/notes-api';
import { NoteEditor } from '../notes/note-editor';
import { Layout } from '../layout/layout';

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

interface ChapterProgress {
  book: string;
  chapter: number;
  readAt: string;
}

@Component({
  selector: 'app-reader',
  imports: [NoteEditor],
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
  translation = signal('kjv');
  translationOpen = signal(false);
  highlightVerse = signal<number | null>(null);
  selectedNote = signal<Note | null>(null);
  selectedHighlight = signal<Highlight | null>(null);
  chapterRead = signal(false);
  totalChapters = signal(0);

  writingNote = signal(false);
  editingSelectedNote = signal(false);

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

  ngOnInit() {
    this.route.params.subscribe((params) => {
      this.load(params['book'], params['chapter']);
    });

    this.route.queryParams.subscribe((q) => {
      this.highlightVerse.set(q['verse'] ? Number(q['verse']) : null);
    });
  }

  load(book: string, chapter: string) {
    this.error.set('');

    this.http
      .get<Chapter>(`${environment.apiUrl}/api/bible/${book}/${chapter}?translation=${this.translation()}`)
      .subscribe({
        next: (data) => {
          this.chapter.set(data);
          if (this.highlightVerse()) {
            this.scrollToVerse();
          } else {
            window.scrollTo({ top: 0 });
          }
          localStorage.setItem('lastRead', JSON.stringify({ book: data.book, chapter: data.chapter }));
        },
        error: () => this.error.set('Could not load chapter'),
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
        color: '#d9a441',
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

    this.http
      .delete(`${environment.apiUrl}/api/notes/${note.id}`)
      .subscribe(() => {
        this.load(ch.book, String(ch.chapter));
        this.selectedNote.set(null);
      });
  }

  deleteHighlight() {
    const hl = this.selectedHighlight();
    const ch = this.chapter();
    if (!hl || !ch) return;

    this.http
      .delete(`${environment.apiUrl}/api/highlights/${hl.id}`)
      .subscribe(() => {
        this.load(ch.book, String(ch.chapter));
        this.selectedHighlight.set(null);
      });
  }

  colorForVerse(verse: number): string | null {
    if (this.inDragRange(verse)) {
      return '#c4b596';
    }
    if (this.noteForVerse(verse)) {
      return '#c98b5e';
    }
    const match = this.highlights().find(
      (h) => verse >= h.startVerse && verse <= h.endVerse,
    );
    return match ? match.color : null;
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
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (this.menuVerses() || this.selectedNote() || this.selectedHighlight()) return;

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

  private scrollToVerse() {
    const verse = this.highlightVerse();
    if (!verse) return;
    setTimeout(() => {
      document.getElementById('v' + verse)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }
}