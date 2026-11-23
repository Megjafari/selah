import { Component } from '@angular/core';
import { BookPicker } from '../book-picker/book-picker';

@Component({
  selector: 'app-read-books',
  imports: [BookPicker],
  templateUrl: './read-books.html',
  styleUrl: './read-books.css',
})
export class ReadBooks {}