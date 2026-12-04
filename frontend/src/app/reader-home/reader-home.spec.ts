import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ReaderHome } from './reader-home';

describe('ReaderHome', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReaderHome],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
  });

  it('should create', () => {
    const fixture = TestBed.createComponent(ReaderHome);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('shows an error with Try again when the books cannot be loaded', () => {
    const fixture = TestBed.createComponent(ReaderHome);
    const http = TestBed.inject(HttpTestingController);
    const root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();

    http
      .expectOne((r) => r.url.includes('/api/bible/books'))
      .flush('', { status: 502, statusText: 'Bad Gateway' });
    fixture.detectChanges();
    expect(root.querySelector('[role="alert"]')!.textContent).toContain(
      'Could not load the books of the Bible',
    );

    (root.querySelector('.load-error-retry') as HTMLElement).click();
    http
      .expectOne((r) => r.url.includes('/api/bible/books'))
      .flush([{ id: 'GEN', name: 'Genesis', testament: 'OT' }]);
    fixture.detectChanges();
    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(root.textContent).toContain('Genesis');
    http.verify();
  });
});
