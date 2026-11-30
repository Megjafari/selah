import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { LibraryBookPage } from './library-book';
import { environment } from '../../environments/environment';

describe('LibraryBookPage', () => {
  let http: HttpTestingController;
  const base = environment.apiUrl;

  const book = {
    id: 5,
    openLibraryKey: 'OL1W',
    title: 'Mere Christianity',
    authors: 'C.S. Lewis',
    coverId: null,
    firstPublishYear: 1952,
    pageCount: null,
    status: 'reading',
    rating: null,
    noteCount: 0,
    createdAt: '',
    updatedAt: null,
    finishedAt: null,
  };

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [LibraryBookPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { params: of({ id: '5' }) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function create() {
    const fixture = TestBed.createComponent(LibraryBookPage);
    fixture.detectChanges();
    http.expectOne(`${base}/api/library/books/5`).flush(book);
    http
      .expectOne(
        (r) =>
          r.url === `${base}/api/notes` &&
          r.params.get('libraryBookId') === '5' &&
          r.params.get('workspace') === 'library',
      )
      .flush([]);
    fixture.detectChanges();
    return fixture;
  }

  it('shows the book', () => {
    const text = ((create().nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toContain('Mere Christianity');
    expect(text).toContain('C.S. Lewis · 1952');
  });

  it('marks a book finished and rates it, sending the whole update', () => {
    const page = create().componentInstance;

    page.setStatus('finished');
    const status = http.expectOne(`${base}/api/library/books/5`);
    expect(status.request.method).toBe('PUT');
    expect(status.request.body).toEqual({
      title: 'Mere Christianity',
      authors: 'C.S. Lewis',
      status: 'finished',
      rating: null,
    });
    status.flush(null);
    expect(page.book()?.finishedAt).not.toBeNull();

    page.setRating(4);
    const rating = http.expectOne(`${base}/api/library/books/5`);
    expect(rating.request.body).toMatchObject({ status: 'finished', rating: 4 });
    rating.flush(null);
  });

  it('rolls back when saving fails', () => {
    const page = create().componentInstance;

    page.setRating(3);
    http
      .expectOne(`${base}/api/library/books/5`)
      .flush('Rating must be between 1 and 5.', { status: 400, statusText: 'Bad Request' });

    expect(page.book()?.rating).toBeNull();
    expect(page.error()).toBe('Rating must be between 1 and 5.');
  });

  it("opens the book's canvas", () => {
    const page = create().componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    page.openCanvas();
    http.expectOne(`${base}/api/library/books/5/board`).flush({ id: 40, workspace: 'library' });

    expect(navigate).toHaveBeenCalledWith(['/library/boards', '40']);
  });

  it('removes the book after confirmation', () => {
    const page = create().componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    page.remove();
    const req = http.expectOne(`${base}/api/library/books/5`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);

    expect(navigate).toHaveBeenCalledWith(['/library/books']);
  });
});
