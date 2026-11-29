import { Component, computed, inject, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { Note, formatReference } from './notes-api';

@Component({
  selector: 'app-note-card',
  imports: [DatePipe, RouterLink],
  templateUrl: './note-card.html',
})
export class NoteCard {
  private router = inject(Router);

  note = input.required<Note>();
  bookNames = input<Record<string, string>>({});

  edit = output<Note>();
  delete = output<Note>();

  reference = computed(() => formatReference(this.note(), this.bookNames()));

  readInContext() {
    const note = this.note();
    if (!note.book) return;
    this.router.navigate(['/reader', note.book, note.chapter], {
      queryParams: { verse: note.startVerse },
    });
  }
}
