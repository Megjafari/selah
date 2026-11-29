import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { Boards } from './boards';
import { environment } from '../../environments/environment';

describe('Boards', () => {
  let http: HttpTestingController;
  const base = environment.apiUrl;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Boards],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists boards with their note counts', () => {
    const fixture = TestBed.createComponent(Boards);
    fixture.detectChanges();
    const list = http.expectOne((r) => r.method === 'GET' && r.url === `${base}/api/boards`);
    expect(list.request.params.get('workspace')).toBe('shared');
    expect(list.request.params.get('kind')).toBe('board');
    list.flush([
      { id: 1, name: 'Human Nature', description: 'Who we are', createdAt: '', noteCount: 1 },
      { id: 2, name: 'Grace', description: null, createdAt: '', noteCount: 3 },
    ]);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Human Nature');
    expect(text).toContain('1 note');
    expect(text).toContain('3 notes');
  });

  it('keeps the form open and shows why when the name is taken', () => {
    const fixture = TestBed.createComponent(Boards);
    fixture.detectChanges();
    http.expectOne((r) => r.method === 'GET' && r.url === `${base}/api/boards`).flush([]);

    const boards = fixture.componentInstance;
    boards.creating.set(true);
    boards.name.set('Grace');
    boards.create();

    const req = http.expectOne((r) => r.method === 'POST' && r.url === `${base}/api/boards`);
    expect(req.request.body).toEqual({ name: 'Grace', description: '', workspace: 'shared' });
    req.flush("You already have a board named 'Grace'.", { status: 409, statusText: 'Conflict' });

    expect(boards.creating()).toBe(true);
    expect(boards.error()).toBe("You already have a board named 'Grace'.");
  });
});
