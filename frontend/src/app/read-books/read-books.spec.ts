import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ReadBooks } from './read-books';

describe('ReadBooks', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReadBooks],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('should create', () => {
    const fixture = TestBed.createComponent(ReadBooks);
    expect(fixture.componentInstance).toBeTruthy();
  });
});