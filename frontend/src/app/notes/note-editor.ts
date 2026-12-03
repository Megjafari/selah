import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { LibraryApi, LibraryBook } from '../library/library-api';
import { SelectMenu, SelectOption } from '../layout/select-menu';
import {
  BibleReference,
  Board,
  Note,
  NoteKind,
  NoteWorkspace,
  NotesApi,
  boardsForNote,
  errorMessage,
} from './notes-api';

// Create or edit a note: text, reflection/quote, attribution and boards.
// The Bible reference is passed in (or taken from the note) and not edited here.
// Library notes can also pick a book from the library and a place in it.
@Component({
  selector: 'app-note-editor',
  imports: [SelectMenu],
  templateUrl: './note-editor.html',
})
export class NoteEditor implements OnInit {
  private api = inject(NotesApi);
  private library = inject(LibraryApi);

  note = input<Note | null>(null);
  reference = input<BibleReference | null>(null);
  presetBoardIds = input<number[]>([]);
  // A new Library note starts on this book (e.g. when written on the book's page).
  presetLibraryBookId = input<number | null>(null);
  // Where a new note belongs; an existing note keeps its own.
  workspace = input<NoteWorkspace>('bible');
  compact = input(false);

  saved = output<void>();
  cancelled = output<void>();

  content = signal('');
  kind = signal<NoteKind>('reflection');
  attribution = signal('');
  selectedBoardIds = signal<number[]>([]);
  boards = signal<Board[]>([]);
  libraryBooks = signal<LibraryBook[]>([]);
  bookOptions = computed<SelectOption[]>(() => [
    { value: '', label: 'No book' },
    ...this.libraryBooks().map((b) => ({ value: String(b.id), label: b.title })),
  ]);
  libraryBookId = signal<number | null>(null);
  location = signal('');
  newBoardName = signal('');
  addingBoard = signal(false);
  saving = signal(false);
  error = signal('');

  isEdit = computed(() => this.note() !== null);
  noteWorkspace = computed(() => this.note()?.workspace ?? this.workspace());
  isLibrary = computed(() => this.noteWorkspace() === 'library');
  canSave = computed(() => this.content().trim().length > 0 && !this.saving());

  ngOnInit() {
    const note = this.note();
    if (note) {
      this.content.set(note.content);
      this.kind.set(note.kind);
      this.attribution.set(note.attribution ?? '');
      this.selectedBoardIds.set(note.boards.map((b) => b.id));
      this.libraryBookId.set(note.libraryBookId ?? null);
      this.location.set(note.location ?? '');
    } else {
      this.selectedBoardIds.set([...this.presetBoardIds()]);
      this.libraryBookId.set(this.presetLibraryBookId());
    }

    if (this.isLibrary()) {
      this.library.listBooks().subscribe({
        next: (books) =>
          this.libraryBooks.set([...books].sort((a, b) => a.title.localeCompare(b.title))),
        error: () => this.libraryBooks.set([]),
      });
    }

    this.api
      .listBoards({ kind: 'board' })
      .subscribe((boards) => this.boards.set(boardsForNote(boards, this.noteWorkspace())));
  }

  setLibraryBook(value: string) {
    this.libraryBookId.set(value ? Number(value) : null);
    if (!value) this.location.set('');
  }

  isSelected(boardId: number): boolean {
    return this.selectedBoardIds().includes(boardId);
  }

  toggleBoard(boardId: number) {
    this.selectedBoardIds.update((ids) =>
      ids.includes(boardId) ? ids.filter((id) => id !== boardId) : [...ids, boardId],
    );
  }

  createBoard() {
    const name = this.newBoardName().trim();
    if (!name) return;

    this.error.set('');
    this.api.createBoard({ name, description: '', workspace: this.noteWorkspace() }).subscribe({
      next: (board) => {
        this.boards.update((boards) =>
          [...boards, board].sort((a, b) => a.name.localeCompare(b.name)),
        );
        this.selectedBoardIds.update((ids) => [...ids, board.id]);
        this.newBoardName.set('');
        this.addingBoard.set(false);
      },
      error: (err) => this.error.set(errorMessage(err, 'Could not create the board.')),
    });
  }

  save() {
    if (!this.canSave()) return;

    const note = this.note();
    const reference: BibleReference | null = note
      ? note.book !== null
        ? {
            book: note.book,
            chapter: note.chapter!,
            startVerse: note.startVerse!,
            endVerse: note.endVerse!,
          }
        : null
      : this.reference();

    const input = {
      workspace: note ? undefined : this.workspace(),
      content: this.content(),
      kind: this.kind(),
      attribution: this.attribution(),
      boardIds: this.selectedBoardIds(),
      reference,
      librarySource:
        this.libraryBookId() !== null
          ? { libraryBookId: this.libraryBookId()!, location: this.location() }
          : null,
    };

    this.saving.set(true);
    this.error.set('');
    const request: Observable<unknown> = note
      ? this.api.updateNote(note.id, input)
      : this.api.createNote(input);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.saved.emit();
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(errorMessage(err, 'Could not save the note.'));
      },
    });
  }
}
