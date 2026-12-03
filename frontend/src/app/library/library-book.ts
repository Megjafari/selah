import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  AuthorInfo,
  BookSearchResult,
  LibraryApi,
  resultKey,
  authorNames,
  LibraryBook as Book,
  LibraryBookUpdate,
  ReadingStatus,
  STATUSES,
  STATUS_LABEL,
  toUpdate,
} from './library-api';
import { Note, NotesApi, boardPath, errorMessage } from '../notes/notes-api';
import { NoteCard } from '../notes/note-card';
import { NoteEditor } from '../notes/note-editor';
import { BookCover } from './book-cover';
import { StarRating } from './star-rating';
import { Chevron } from '../layout/chevron';
import { BookSheet } from './book-sheet';
import { Shelf } from './shelf';
import { SelectMenu, SelectOption } from '../layout/select-menu';
import { Confirm } from '../layout/confirm';

// One book in the library: status, rating, its notes and a way to its canvas.
// Pages that open a book and want Back to return to them; anything else
// goes back to Books.
const BACK_TO: Record<string, { link: string; label: string }> = {
  overview: { link: '/library', label: 'My bookshelf' },
};

export function backLink(state: unknown): { link: string; label: string } {
  const from = (state as { from?: unknown } | null)?.from;
  return (typeof from === 'string' && BACK_TO[from]) || { link: '/library/books', label: 'Books' };
}

@Component({
  selector: 'app-library-book',
  imports: [
    DatePipe,
    NgTemplateOutlet,
    RouterLink,
    NoteCard,
    NoteEditor,
    BookCover,
    StarRating,
    Chevron,
    BookSheet,
    Shelf,
    SelectMenu,
  ],
  templateUrl: './library-book.html',
  styleUrl: './library-book.css',
})
export class LibraryBookPage implements OnInit {
  private confirm = inject(Confirm);
  private api = inject(LibraryApi);
  private notesApi = inject(NotesApi);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  // Back goes to the page the book was opened from, when it said so.
  readonly back = backLink(
    this.router.currentNavigation()?.extras.state ??
      (typeof history !== 'undefined' ? history.state : null),
  );

  readonly STATUSES = STATUSES;
  readonly STATUS_LABEL = STATUS_LABEL;
  readonly statusOptions: SelectOption[] = STATUSES.map((s) => ({
    value: s,
    label: STATUS_LABEL[s],
  }));

  bookId = signal(0);
  book = signal<Book | null>(null);
  notes = signal<Note[]>([]);
  notFound = signal(false);
  error = signal('');

  editing = signal(false);
  // Title and author can be changed only on books typed in by hand; a book
  // found through search keeps what Google Books or Open Library says.
  addedByHand = computed(() => {
    const b = this.book();
    return !!b && !b.googleBooksId && !b.openLibraryKey;
  });
  title = signal('');
  authors = signal('');

  creating = signal(false);
  editingNoteId = signal<number | null>(null);
  openingCanvas = signal(false);

  // About the author(s), from Wikipedia, under the description.
  authorInfo = signal<AuthorInfo[]>([]);
  openBios = signal<Set<string>>(new Set());
  private authorsFor = '';

  // "You might also like": more by the author and on the same subject.
  // Null while loading; hidden when there is nothing (or the lookup fails).
  readonly resultKey = resultKey;
  similar = signal<BookSearchResult[] | null>(null);
  similarOpen = signal<BookSearchResult | null>(null);
  // Books added from the recommendations, by result key.
  similarAdded = signal<Map<string, Book>>(new Map());
  readonly skeletons = [1, 2, 3, 4, 5, 6];

  // The description is long; shown clamped until opened.
  descriptionOpen = signal(false);
  private detailsAskedFor = 0;

  ngOnInit() {
    this.route.params.subscribe((params) => {
      this.bookId.set(Number(params['id']));
      this.editing.set(false);
      this.creating.set(false);
      this.editingNoteId.set(null);
      this.descriptionOpen.set(false);
      this.similarOpen.set(null);
      this.load();
      this.loadSimilar();
    });
  }

  load() {
    const id = this.bookId();
    this.api.getBook(id).subscribe({
      next: (book) => {
        this.book.set(book);
        this.notFound.set(false);
        this.loadAuthors(book.authors);
      },
      error: () => this.notFound.set(true),
      complete: () => this.loadMissingDetails(id),
    });
    this.loadNotes();
  }

  // Books saved before Google Books (or by hand) have no description yet:
  // ask the server to look it up, once per visit.
  private loadMissingDetails(id: number) {
    const book = this.book();
    if (!book || book.id !== id || book.description || this.detailsAskedFor === id) return;
    this.detailsAskedFor = id;
    this.api.loadDetails(id).subscribe({
      next: (updated) => {
        if (this.book()?.id === id) this.book.set(updated);
      },
      error: () => {
        // Without a description the page works as before.
      },
    });
  }

  private loadSimilar() {
    const id = this.bookId();
    this.similar.set(null);
    this.similarAdded.set(new Map());
    this.api.similar(id).subscribe({
      next: (books) => {
        if (this.bookId() === id) this.similar.set(books);
      },
      error: () => {
        if (this.bookId() === id) this.similar.set([]);
      },
    });
  }

  onSimilarAdded(result: BookSearchResult, book: Book) {
    this.similarAdded.update((added) => new Map(added).set(resultKey(result), book));
  }

  bookAuthors(book: BookSearchResult): string {
    return book.authors.join(', ') || 'Unknown author';
  }

  private loadAuthors(authors: string | null) {
    const key = authors ?? '';
    if (key === this.authorsFor) return;
    this.authorsFor = key;
    this.authorInfo.set([]);
    for (const name of authorNames(authors)) {
      this.api.author(name).subscribe((info) => {
        if (!info || this.authorsFor !== key) return;
        // Two names can lead to the same page.
        this.authorInfo.update((list) =>
          list.some((a) => a.sourceUrl === info.sourceUrl) ? list : [...list, info],
        );
      });
    }
  }

  toggleBio(author: AuthorInfo) {
    this.openBios.update((open) => {
      const next = new Set(open);
      if (!next.delete(author.sourceUrl)) next.add(author.sourceUrl);
      return next;
    });
  }

  private loadNotes() {
    this.notesApi
      .listNotes({ workspace: 'library', libraryBookId: this.bookId() })
      .subscribe((notes) => this.notes.set(notes));
  }

  // Saves right away and rolls back if the server refuses.
  private save(changes: Partial<LibraryBookUpdate>) {
    const book = this.book();
    if (!book) return;

    const update = toUpdate(book, changes);
    const finishing = update.status === 'finished' && book.status !== 'finished';
    this.book.set({
      ...book,
      ...update,
      finishedAt:
        update.status !== 'finished'
          ? null
          : finishing
            ? new Date().toISOString()
            : book.finishedAt,
    });
    this.error.set('');
    this.api.updateBook(book.id, update).subscribe({
      error: (err) => {
        this.book.set(book);
        this.error.set(errorMessage(err, 'Could not save the book.'));
      },
    });
  }

  setStatus(status: ReadingStatus) {
    if (this.book()?.status !== status) this.save({ status });
  }

  setRating(rating: number | null) {
    this.save({ rating });
  }

  startEdit() {
    const book = this.book();
    if (!book || !this.addedByHand()) return;
    this.title.set(book.title);
    this.authors.set(book.authors ?? '');
    this.editing.set(true);
  }

  saveEdit() {
    const title = this.title().trim();
    if (!title) return;
    this.save({ title, authors: this.authors().trim() || null });
    this.editing.set(false);
  }

  // The editor opens above the notes, under the book: bring it into view.
  newNote() {
    this.creating.set(true);
    this.editingNoteId.set(null);
    setTimeout(() =>
      document.getElementById('notes')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }),
    );
  }

  openCanvas() {
    this.openingCanvas.set(true);
    this.api.getBookBoard(this.bookId()).subscribe({
      next: (board) => {
        this.openingCanvas.set(false);
        try {
          localStorage.setItem('boardView', 'canvas');
        } catch {
          // The board page falls back to its default view.
        }
        this.router.navigate(boardPath(board));
      },
      error: () => {
        this.openingCanvas.set(false);
        this.error.set('Could not open the canvas.');
      },
    });
  }

  async remove() {
    const book = this.book();
    if (!book) return;
    const notes = book.noteCount > 0 ? ' Its notes are kept and stay under Library > Notes.' : '';
    const ok = await this.confirm.ask({
      title: `Remove "${book.title}" from your library?`,
      message: `Its canvas is deleted.${notes}`,
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;

    this.api.deleteBook(book.id).subscribe({
      next: () => this.router.navigate(['/library/books']),
      error: () => this.error.set('Could not remove the book.'),
    });
  }

  onNoteSaved() {
    this.creating.set(false);
    this.editingNoteId.set(null);
    this.loadNotes();
    this.refreshCount();
  }

  async deleteNote(note: Note) {
    if (
      !(await this.confirm.ask({
        title: 'Delete this note?',
        message: 'It is deleted everywhere it appears. This cannot be undone.',
        confirmLabel: 'Delete',
        danger: true,
      }))
    )
      return;
    this.notesApi.deleteNote(note.id).subscribe(() => {
      this.loadNotes();
      this.refreshCount();
    });
  }

  private refreshCount() {
    this.api.getBook(this.bookId()).subscribe((book) => this.book.set(book));
  }
}
