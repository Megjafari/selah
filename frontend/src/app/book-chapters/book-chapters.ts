import { Component, inject, signal, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { environment } from '../../environments/environment';
import { bookInfo, BookInfo } from './book-info';
import { LoadError } from '../layout/load-error';

interface Book {
  id: string;
  name: string;
  testament: string;
}

@Component({
  selector: 'app-book-chapters',
  imports: [LoadError],
  templateUrl: './book-chapters.html',
  styleUrl: './book-chapters.css',
})
export class BookChapters implements OnInit {
  private http = inject(HttpClient);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  book = signal('');
  bookName = signal('');
  chapters = signal<number[]>([]);
  info = signal<BookInfo | null>(null);
  error = signal(false);

  ngOnInit() {
    this.route.params.subscribe((params) => {
      const book = params['book'];
      this.book.set(book);
      this.info.set(bookInfo[book] ?? null);
      this.load();
    });
  }

  load() {
    const book = this.book();
    this.error.set(false);
    this.http
      .get<number[]>(`${environment.apiUrl}/api/bible/books/${book}/chapters?translation=kjv`)
      .subscribe({
        next: (data) => this.chapters.set(data),
        error: () => this.error.set(true),
      });

    this.http.get<Book[]>(`${environment.apiUrl}/api/bible/books?translation=kjv`).subscribe({
      next: (books) => {
        const match = books.find((b) => b.id === book);
        this.bookName.set(match ? match.name : book);
      },
      // The id is a fine title until the name can be loaded.
      error: () => this.bookName.set(book),
    });
  }

  openChapter(chapter: number) {
    this.router.navigate(['/reader', this.book(), chapter]);
  }
}
