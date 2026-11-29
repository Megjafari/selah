import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Board, NotesApi, errorMessage } from '../notes/notes-api';

@Component({
  selector: 'app-boards',
  imports: [RouterLink],
  templateUrl: './boards.html',
})
export class Boards implements OnInit {
  private api = inject(NotesApi);

  boards = signal<Board[]>([]);
  loading = signal(true);
  creating = signal(false);
  name = signal('');
  description = signal('');
  error = signal('');

  ngOnInit() {
    this.load();
  }

  load() {
    this.api.listBoards().subscribe({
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
    this.api.createBoard({ name, description: this.description() }).subscribe({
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
