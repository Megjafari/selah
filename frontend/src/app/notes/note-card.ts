import { Component, computed, inject, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { Note, formatLibrarySource, formatReference } from './notes-api';

@Component({
  selector: 'app-note-card',
  imports: [DatePipe, RouterLink],
  templateUrl: './note-card.html',
})
export class NoteCard {
  private router = inject(Router);

  note = input.required<Note>();
  bookNames = input<Record<string, string>>({});
  // Off where notes are only shown, such as an overview.
  showActions = input(true);

  edit = output<Note>();
  delete = output<Note>();

  reference = computed(() => formatReference(this.note(), this.bookNames()));
  librarySource = computed(() => formatLibrarySource(this.note()));

  readInContext() {
    const note = this.note();
    if (!note.book) return;
    this.router.navigate(['/reader', note.book, note.chapter], {
      queryParams: { verse: note.startVerse },
    });
  }
}
