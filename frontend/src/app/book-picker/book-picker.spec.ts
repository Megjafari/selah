import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { BookPicker } from './book-picker';

describe('BookPicker', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BookPicker],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('should create', () => {
    const fixture = TestBed.createComponent(BookPicker);
    expect(fixture.componentInstance).toBeTruthy();
  });
});