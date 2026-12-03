import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Component } from '@angular/core';

@Component({ template: '' })
class Blank {}

const boardRoutes = [
  'boards',
  'boards/:id',
  'bible/boards',
  'bible/boards/:id',
  'library/boards',
  'library/boards/:id',
].map((path) => ({
  path,
  component: Blank,
}));
import { BoardDetail } from './board-detail';
import { environment } from '../../environments/environment';
import { Confirm } from '../layout/confirm';

describe('BoardDetail', () => {
  let http: HttpTestingController;
  const base = environment.apiUrl;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BoardDetail],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(boardRoutes),
        { provide: ActivatedRoute, useValue: { params: of({ id: '3' }) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function create() {
    const fixture = TestBed.createComponent(BoardDetail);
    fixture.detectChanges();
    http.expectOne(`${base}/api/bible/books?translation=kjv`).flush([]);
    http
      .expectOne(`${base}/api/boards/3`)
      .flush({ id: 3, name: 'Grace', description: null, createdAt: '', noteCount: 0 });
    http
      .expectOne((r) => r.url === `${base}/api/notes` && r.params.get('boardId') === '3')
      .flush([]);
    fixture.detectChanges();
    return fixture;
  }

  it('loads the board and its notes', () => {
    const fixture = create();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Grace');
  });

  it('deletes only the board after confirmation and goes back to the list', async () => {
    const fixture = create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    vi.spyOn(TestBed.inject(Confirm), 'ask').mockResolvedValue(true);

    await fixture.componentInstance.deleteBoard();

    const req = http.expectOne(`${base}/api/boards/3`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
    expect(navigate).toHaveBeenCalledWith(['/boards']);
    http.expectNone((r) => r.method === 'DELETE' && r.url.includes('/api/notes'));
  });

  it('does nothing when deletion is not confirmed', async () => {
    const fixture = create();
    vi.spyOn(TestBed.inject(Confirm), 'ask').mockResolvedValue(false);

    await fixture.componentInstance.deleteBoard();

    http.expectNone((r) => r.method === 'DELETE');
  });

  it('shows not found for a board that is missing or not yours', () => {
    const fixture = TestBed.createComponent(BoardDetail);
    fixture.detectChanges();
    http.expectOne(`${base}/api/bible/books?translation=kjv`).flush([]);
    http
      .expectOne(`${base}/api/boards/3`)
      .flush('Not found', { status: 404, statusText: 'Not Found' });
    http.expectOne((r) => r.url === `${base}/api/notes`).flush([]);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'This board does not exist.',
    );
  });

  it('shows a book canvas by the book name, without edit or delete', () => {
    localStorage.setItem('boardView', 'list');
    const fixture = TestBed.createComponent(BoardDetail);
    fixture.detectChanges();
    http
      .expectOne(`${base}/api/bible/books?translation=kjv`)
      .flush([{ id: 'ROM', name: 'Romans' }]);
    http.expectOne(`${base}/api/boards/3`).flush({
      id: 3,
      name: 'ROM',
      description: null,
      createdAt: '',
      noteCount: 0,
      workspace: 'bible',
      kind: 'book',
      book: 'ROM',
    });
    http.expectOne((r) => r.url === `${base}/api/notes`).flush([]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const text = el.textContent ?? '';

    expect(text).toContain('Romans');
    expect(text).toContain('Read Romans');
    expect(el.querySelector('.link-back')?.textContent?.trim()).toBe('Bible boards');
    expect(text).not.toContain('Edit board');
    expect(text).not.toContain('Delete board');
  });

  it('shows a library book canvas by its title, with a way to the book and to add notes', () => {
    localStorage.setItem('boardView', 'list');
    const fixture = TestBed.createComponent(BoardDetail);
    fixture.detectChanges();
    http.expectOne(`${base}/api/bible/books?translation=kjv`).flush([]);
    http.expectOne(`${base}/api/boards/3`).flush({
      id: 3,
      name: 'Mere Christianity',
      description: null,
      createdAt: '',
      noteCount: 0,
      workspace: 'library',
      kind: 'book',
      book: null,
      libraryBookId: 5,
    });
    http.expectOne((r) => r.url === `${base}/api/notes`).flush([]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const text = el.textContent ?? '';

    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Mere Christianity');
    expect(el.querySelector('a[href="/library/books/5"]')?.textContent).toContain('Open book');
    expect(el.querySelector('.link-back')?.textContent?.trim()).toBe('Book canvases');
    expect(text).not.toContain('Edit board');
    expect(fixture.componentInstance.isLibraryBook()).toBe(true);
  });
});
