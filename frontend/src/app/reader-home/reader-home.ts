import { Component, inject, signal, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { environment } from '../../environments/environment';
import { LoadError } from '../layout/load-error';

interface Book {
  id: string;
  name: string;
  testament: string;
}

@Component({
  selector: 'app-reader-home',
  imports: [LoadError],
  templateUrl: './reader-home.html',
  styleUrl: './reader-home.css',
})
export class ReaderHome implements OnInit {
  private http = inject(HttpClient);
  private router = inject(Router);

  books = signal<Book[]>([]);
  loading = signal(true);
  error = signal(false);
  lastRead = signal<{ book: string; chapter: number } | null>(null);

  ngOnInit() {
    const saved = localStorage.getItem('lastRead');
    if (saved) {
      this.lastRead.set(JSON.parse(saved));
    }

    this.load();
  }

  load() {
    this.loading.set(true);
    this.error.set(false);
    this.http.get<Book[]>(`${environment.apiUrl}/api/bible/books?translation=kjv`).subscribe({
      next: (data) => {
        this.books.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  oldTestament(): Book[] {
    return this.books().filter((b) => b.testament === 'OT');
  }

  newTestament(): Book[] {
    return this.books().filter((b) => b.testament === 'NT');
  }

  selectBook(book: Book) {
    this.router.navigate(['/reader', book.id]);
  }

  continueReading() {
    const last = this.lastRead();
    if (last) {
      this.router.navigate(['/reader', last.book, last.chapter]);
    }
  }
}
