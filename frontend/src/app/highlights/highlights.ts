import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { EMPTY, catchError, from, mergeMap } from 'rxjs';
import { environment } from '../../environments/environment';
import { BOOKS, BOOK_NAMES } from '../bible/canon';
import { Confirm } from '../layout/confirm';
import { EmptyState } from '../layout/empty-state';
import { LoadError } from '../layout/load-error';
import { formatReference } from '../notes/notes-api';
import { PEN_COLORS, PenColor, highlightColor } from '../reader/reader';

export interface Highlight {
  id: number;
  color: string;
  book: string;
  chapter: number;
  startVerse: number;
  endVerse: number;
  createdAt: string;
}

interface ChapterText {
  verses: { verse: number; text: string }[];
}

export type HighlightOrder = 'newest' | 'bible';

const ORDER_KEY = 'highlightsOrder';
const BIBLE_ORDER = new Map(BOOKS.map((b, i) => [b.id, i]));

@Component({
  selector: 'app-highlights',
  imports: [RouterLink, EmptyState, LoadError],
  templateUrl: './highlights.html',
  styleUrl: './highlights.css',
})
export class Highlights implements OnInit {
  private http = inject(HttpClient);
  private confirm = inject(Confirm);
  private base = `${environment.apiUrl}/api`;

  highlights = signal<Highlight[]>([]);
  loading = signal(true);
  error = signal(false);
  deleteFailed = signal(false);
  color = signal<PenColor | null>(null);
  order = signal<HighlightOrder>(localStorage.getItem(ORDER_KEY) === 'bible' ? 'bible' : 'newest');

  // Verse text by "BOOK.chapter"; null while loading, missing if it failed.
  private texts = signal(new Map<string, Map<number, string> | null>());

  colors = computed(() =>
    PEN_COLORS.map((c) => ({
      color: c,
      swatch: highlightColor(c),
      count: this.highlights().filter((h) => colorOf(h) === c).length,
    })).filter((c) => c.count > 0),
  );

  summary = computed(() => {
    const all = this.highlights();
    const books = new Set(all.map((h) => h.book)).size;
    const n = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
    return `${n(all.length, 'highlight')} in ${n(books, 'book')}`;
  });

  // The highlights shown, in groups: one per book in Bible order, or a
  // single group, newest first.
  groups = computed(() => {
    const shown = this.highlights()
      .filter((h) => !this.color() || colorOf(h) === this.color())
      .map((h) => this.view(h));

    if (this.order() === 'newest') {
      return [{ title: null, items: shown.sort((a, b) => b.createdAt.localeCompare(a.createdAt)) }];
    }

    shown.sort(
      (a, b) =>
        (BIBLE_ORDER.get(a.book) ?? 99) - (BIBLE_ORDER.get(b.book) ?? 99) ||
        a.chapter - b.chapter ||
        a.startVerse - b.startVerse,
    );
    const groups: { title: string | null; items: typeof shown }[] = [];
    for (const h of shown) {
      const title = BOOK_NAMES[h.book] ?? h.book;
      if (groups.at(-1)?.title !== title) groups.push({ title, items: [] });
      groups.at(-1)!.items.push(h);
    }
    return groups;
  });

  shownCount = computed(() => this.groups().reduce((n, g) => n + g.items.length, 0));

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.error.set(false);
    this.http.get<Highlight[]>(`${this.base}/highlights`).subscribe({
      next: (highlights) => {
        this.highlights.set(highlights);
        this.loading.set(false);
        this.loadTexts(highlights);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  setOrder(order: HighlightOrder) {
    this.order.set(order);
    localStorage.setItem(ORDER_KEY, order);
  }

  toggleColor(color: PenColor) {
    this.color.update((c) => (c === color ? null : color));
  }

  async remove(h: Highlight) {
    const ok = await this.confirm.ask({
      title: 'Remove this highlight?',
      message: formatReference(h, BOOK_NAMES) ?? undefined,
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    this.deleteFailed.set(false);
    this.http.delete(`${this.base}/highlights/${h.id}`).subscribe({
      next: () => this.highlights.update((all) => all.filter((x) => x.id !== h.id)),
      error: () => this.deleteFailed.set(true),
    });
  }

  private view(h: Highlight) {
    const key = `${h.book}.${h.chapter}`;
    const texts = this.texts();
    const chapter = texts.get(key);
    const verses: { verse: number; text: string }[] = [];
    if (chapter) {
      for (let v = h.startVerse; v <= h.endVerse; v++) {
        const text = chapter.get(v);
        if (text) verses.push({ verse: v, text });
      }
    }
    return {
      ...h,
      reference: formatReference(h, BOOK_NAMES)!,
      swatch: highlightColor(h.color),
      date: new Date(h.createdAt).toLocaleDateString('en', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }),
      textLoading: texts.has(key) && chapter === null,
      verses,
    };
  }

  // Each chapter once, a few at a time. A chapter that fails just shows
  // its highlights without the text.
  private loadTexts(highlights: Highlight[]) {
    const keys = [...new Set(highlights.map((h) => `${h.book}.${h.chapter}`))];
    this.texts.set(new Map(keys.map((k) => [k, null])));
    from(keys)
      .pipe(
        mergeMap((key) => {
          const [book, chapter] = key.split('.');
          return this.http
            .get<ChapterText>(`${this.base}/bible/${book}/${chapter}?translation=kjv`)
            .pipe(
              catchError(() => {
                this.setText(key, undefined);
                return EMPTY;
              }),
              mergeMap((c) => {
                this.setText(key, new Map(c.verses.map((v) => [v.verse, v.text])));
                return EMPTY;
              }),
            );
        }, 3),
      )
      .subscribe();
  }

  private setText(key: string, verses: Map<number, string> | undefined) {
    this.texts.update((all) => {
      const next = new Map(all);
      if (verses) next.set(key, verses);
      else next.delete(key);
      return next;
    });
  }
}

// Older highlights saved a fixed colour; they show as yellow.
function colorOf(h: Highlight): PenColor {
  return PEN_COLORS.includes(h.color as PenColor) ? (h.color as PenColor) : 'yellow';
}
