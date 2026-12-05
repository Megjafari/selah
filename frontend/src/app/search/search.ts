import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged, last, switchMap, of, catchError } from 'rxjs';
import { BOOK_NAMES } from '../bible/canon';
import { BookCover } from '../library/book-cover';
import { LibraryApi, LibraryBook } from '../library/library-api';
import { NavIcon } from '../layout/nav-icon';
import { Board, Note, NotesApi, formatReference } from '../notes/notes-api';
import { Passage, findPassages } from './passage';

const RECENT_KEY = 'selah.recentSearches';

export interface Part {
  text: string;
  match: boolean;
}

// Splits text around every match of the query, to mark the matches.
export function markMatches(text: string, query: string): Part[] {
  const q = query.trim();
  if (!q) return [{ text, match: false }];
  const lower = text.toLowerCase();
  const needle = q.toLowerCase();
  const parts: Part[] = [];
  let from = 0;
  for (let i = lower.indexOf(needle); i !== -1; i = lower.indexOf(needle, i + needle.length)) {
    if (i > from) parts.push({ text: text.slice(from, i), match: false });
    parts.push({ text: text.slice(i, i + needle.length), match: true });
    from = i + needle.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from), match: false });
  return parts;
}

// About `size` characters of text around its first match, with ellipses.
export function snippet(text: string, query: string, size = 160): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= size) return flat;
  const at = flat.toLowerCase().indexOf(query.trim().toLowerCase());
  const start = Math.max(0, Math.min(at - Math.floor(size / 3), flat.length - size));
  const piece = flat.slice(start, start + size).trim();
  return `${start > 0 ? '…' : ''}${piece}${start + size < flat.length ? '…' : ''}`;
}

@Component({
  selector: 'app-search',
  imports: [RouterLink, BookCover, NavIcon],
  templateUrl: './search.html',
  styleUrl: './search.css',
})
export class Search implements OnInit {
  private notesApi = inject(NotesApi);
  private libraryApi = inject(LibraryApi);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  query = signal('');
  private noteQuery = new Subject<string>();
  notes = signal<Note[]>([]);
  notesLoading = signal(false);
  notesFailed = signal(false);
  private books = signal<LibraryBook[]>([]);
  private boards = signal<Board[]>([]);
  recent = signal<string[]>(readRecent());

  private q = computed(() => this.query().trim().toLowerCase());
  hasQuery = computed(() => this.q().length > 0);

  passages = computed(() => findPassages(this.query()));

  bookResults = computed(() => {
    const q = this.q();
    if (!q) return [];
    return this.books()
      .filter(
        (b) => b.title.toLowerCase().includes(q) || (b.authors ?? '').toLowerCase().includes(q),
      )
      .slice(0, 6);
  });

  boardResults = computed(() => {
    const q = this.q();
    if (!q) return [];
    return this.boards()
      .map((b) => ({ ...b, name: boardName(b) }))
      .filter(
        (b) => b.name.toLowerCase().includes(q) || (b.description ?? '').toLowerCase().includes(q),
      )
      .slice(0, 6)
      .map((b) => ({ ...b, link: boardLink(b), place: boardPlace(b) }));
  });

  noteResults = computed(() =>
    this.notes()
      .slice(0, 20)
      .map((n) => ({
        ...n,
        link: noteLink(n),
        source: noteSource(n),
        text: markMatches(snippet(n.content, this.query()), this.query()),
      })),
  );

  total = computed(
    () =>
      this.passages().length +
      this.bookResults().length +
      this.boardResults().length +
      this.noteResults().length,
  );

  ngOnInit() {
    const ignore = () => {};
    this.libraryApi
      .listBooks()
      .pipe(last())
      .subscribe({ next: (b) => this.books.set(b), error: ignore });
    this.notesApi.listBoards().subscribe({ next: (b) => this.boards.set(b), error: ignore });

    this.noteQuery
      .pipe(
        debounceTime(250),
        distinctUntilChanged(),
        switchMap((q) => {
          if (q.length < 2) return of([] as Note[]);
          this.notesLoading.set(true);
          this.notesFailed.set(false);
          return this.notesApi.listNotes({ q }).pipe(
            catchError(() => {
              this.notesFailed.set(true);
              return of([] as Note[]);
            }),
          );
        }),
      )
      .subscribe((notes) => {
        this.notes.set(notes);
        this.notesLoading.set(false);
      });

    // Follow the address too: Back, or a link to /search?q=…, changes the search.
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const q = params.get('q') ?? '';
      if (q === this.query().trim()) return;
      this.query.set(q);
      this.noteQuery.next(q.trim());
    });
  }

  setQuery(value: string) {
    this.query.set(value);
    this.noteQuery.next(value.trim());
    // Keep the search in the address, so Back returns to it.
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { q: value.trim() || null },
      replaceUrl: true,
    });
  }

  // Enter opens the first result.
  submit(event: Event) {
    event.preventDefault();
    const first = this.passages()[0];
    if (first) return this.openPassage(first);
    this.remember();
    const book = this.bookResults()[0];
    if (book) this.router.navigate(['/library/books', book.id]);
    else {
      const note = this.noteResults()[0];
      if (note) this.router.navigateByUrl(note.link);
    }
  }

  openPassage(p: Passage) {
    this.remember();
    this.router.navigate(
      p.chapter ? ['/reader', p.book.id, p.chapter] : ['/reader', p.book.id],
      p.verse ? { queryParams: { verse: p.verse } } : {},
    );
  }

  // The search is kept once a result is opened.
  remember() {
    const q = this.query().trim();
    if (!q) return;
    const recent = [q, ...this.recent().filter((r) => r.toLowerCase() !== q.toLowerCase())].slice(
      0,
      6,
    );
    this.recent.set(recent);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
    } catch {
      // Remembering searches is a convenience only.
    }
  }

  clearRecent() {
    this.recent.set([]);
    localStorage.removeItem(RECENT_KEY);
  }

  mark(text: string): Part[] {
    return markMatches(text, this.query());
  }
}

function noteLink(n: Note): string {
  if (n.book) return `/reader/${n.book}/${n.chapter}?verse=${n.startVerse}`;
  if (n.libraryBookId) return `/library/books/${n.libraryBookId}`;
  return n.workspace === 'library' ? '/library/notes' : '/notes';
}

function noteSource(n: Note): string {
  if (n.book) return formatReference(n, BOOK_NAMES) ?? 'Bible';
  if (n.libraryBookTitle)
    return n.location ? `${n.libraryBookTitle}, ${n.location}` : n.libraryBookTitle;
  return n.workspace === 'library'
    ? 'Library note'
    : n.workspace === 'shared'
      ? 'Note'
      : 'Bible note';
}

// A Bible book's canvas is stored as "JHN" but shown as "John".
function boardName(b: Board): string {
  return b.kind === 'book' && b.book ? (BOOK_NAMES[b.book] ?? b.name) : b.name;
}

function boardLink(b: Board): string {
  if (b.workspace === 'bible') return `/bible/boards/${b.id}`;
  if (b.workspace === 'library') return `/library/boards/${b.id}`;
  return `/boards/${b.id}`;
}

function boardPlace(b: Board): string {
  const where =
    b.workspace === 'bible' ? 'Bible' : b.workspace === 'library' ? 'Library' : 'Shared';
  const count = `${b.noteCount} ${b.noteCount === 1 ? 'note' : 'notes'}`;
  return `${where} · ${count}`;
}

function readRecent(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((s) => typeof s === 'string').slice(0, 6) : [];
  } catch {
    return [];
  }
}
