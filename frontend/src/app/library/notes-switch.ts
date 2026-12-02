import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export type NotesView = 'notes' | 'canvases' | 'boards';

// Library > Notes: one switch for its three views.
@Component({
  selector: 'app-notes-switch',
  // A block, so the page's spacing holds around it.
  host: { class: 'block' },
  imports: [RouterLink],
  template: `
    <nav class="mode-switch" aria-label="Notes">
      @for (v of views; track v.id) {
        <a
          [routerLink]="v.path"
          [class.on]="current() === v.id"
          [attr.aria-current]="current() === v.id ? 'page' : null"
          >{{ v.label }}</a
        >
      }
    </nav>
  `,
})
export class NotesSwitch {
  current = input.required<NotesView>();

  readonly views: { id: NotesView; label: string; path: string }[] = [
    { id: 'notes', label: 'Notes', path: '/library/notes' },
    { id: 'canvases', label: 'Book canvases', path: '/library/notes/canvases' },
    { id: 'boards', label: 'Boards', path: '/library/notes/boards' },
  ];
}
