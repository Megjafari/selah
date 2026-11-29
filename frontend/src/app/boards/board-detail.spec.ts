import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { BoardDetail } from './board-detail';
import { environment } from '../../environments/environment';

describe('BoardDetail', () => {
  let http: HttpTestingController;
  const base = environment.apiUrl;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BoardDetail],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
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

  it('deletes only the board after confirmation and goes back to the list', () => {
    const fixture = create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    fixture.componentInstance.deleteBoard();

    const req = http.expectOne(`${base}/api/boards/3`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
    expect(navigate).toHaveBeenCalledWith(['/boards']);
    http.expectNone((r) => r.method === 'DELETE' && r.url.includes('/api/notes'));
  });

  it('does nothing when deletion is not confirmed', () => {
    const fixture = create();
    vi.spyOn(window, 'confirm').mockReturnValue(false);

    fixture.componentInstance.deleteBoard();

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
});
