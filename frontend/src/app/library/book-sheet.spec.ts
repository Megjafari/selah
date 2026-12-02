import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { BookSheet } from './book-sheet';

describe('BookSheet', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BookSheet],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
  });

  it('keeps the page behind it from scrolling while open', () => {
    const root = document.documentElement;
    const fixture = TestBed.createComponent(BookSheet);
    fixture.componentRef.setInput('book', {
      key: 'g1',
      title: 'Knowing God',
      authors: ['J.I. Packer'],
      firstPublishYear: 1973,
      coverId: null,
      pageCount: null,
    });
    fixture.detectChanges();
    expect(root.style.overflow).toBe('hidden');

    fixture.destroy();
    expect(root.style.overflow).toBe('');
  });
});
