import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EmptyState } from '../layout/empty-state';
import { Board, NoteWorkspace, NotesApi, boardPath, errorMessage } from '../notes/notes-api';

@Component({
  selector: 'app-boards',
  imports: [RouterLink, EmptyState],
  templateUrl: './boards.html',
})
// The user's own boards in one workspace: the Shared Canvas page, or the
// Boards tab of the Bible (and later Library) boards page.
export class Boards implements OnInit {
  private api = inject(NotesApi);

  workspace = input<NoteWorkspace>('shared');
  // Shown inside another page: no page title.
  embedded = input(false);

  readonly boardPath = boardPath;
  boards = signal<Board[]>([]);
  loading = signal(true);
  creating = signal(false);
  name = signal('');
  description = signal('');
  error = signal('');

  empty = computed(() => !this.loading() && !this.error() && this.boards().length === 0);

  emptyText = computed(() =>
    this.workspace() === 'library'
      ? 'Boards gather notes from several books around one subject. Create one for a subject you keep coming back to.'
      : this.workspace() === 'bible'
        ? 'Boards gather notes from several books of the Bible around one subject. Create one for a subject you keep coming back to.'
        : 'Mix notes and quotes from the Bible and your books around one subject. Create one for a subject you keep coming back to.',
  );

  ngOnInit() {
    this.load();
  }

  load() {
    this.api.listBoards({ workspace: this.workspace(), kind: 'board' }).subscribe({
      next: (boards) => {
        this.boards.set(boards);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load boards.');
        this.loading.set(false);
      },
    });
  }

  create() {
    const name = this.name().trim();
    if (!name) return;

    this.error.set('');
    this.api
      .createBoard({ name, description: this.description(), workspace: this.workspace() })
      .subscribe({
        next: () => {
          this.name.set('');
          this.description.set('');
          this.creating.set(false);
          this.load();
        },
        error: (err) => this.error.set(errorMessage(err, 'Could not create the board.')),
      });
  }

  cancel() {
    this.creating.set(false);
    this.name.set('');
    this.description.set('');
    this.error.set('');
  }
}
