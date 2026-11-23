import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ReadingHistory } from './reading-history';

describe('ReadingHistory', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReadingHistory],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('should create', () => {
    const fixture = TestBed.createComponent(ReadingHistory);
    expect(fixture.componentInstance).toBeTruthy();
  });
});