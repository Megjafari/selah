import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { BibleBoards } from './bible-boards';
import { environment } from '../../environments/environment';

describe('BibleBoards', () => {
  let http: HttpTestingController;
  const base = environment.apiUrl;

  const bookBoard = (id: number, book: string, noteCount: number) => ({
    id,
    name: book,
    description: null,
    createdAt: '',
    noteCount,
    workspace: 'bible',
    kind: 'book',
    book,
  });

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [BibleBoards],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function create() {
    const fixture = TestBed.createComponent(BibleBoards);
    fixture.detectChanges();
    http.expectOne(`${base}/api/bible/books?translation=kjv`).flush([
      { id: 'GEN', name: 'Genesis' },
      { id: 'JHN', name: 'John' },
      { id: 'ROM', name: 'Romans' },
    ]);
    const list = http.expectOne((r) => r.url === `${base}/api/boards`);
    expect(list.request.params.get('workspace')).toBe('bible');
    expect(list.request.params.get('kind')).toBe('book');
    list.flush([bookBoard(3, 'ROM', 2), bookBoard(2, 'GEN', 1)]);
    fixture.detectChanges();
    return fixture;
  }

  it('lists book canvases by name in Bible order', () => {
    const fixture = create();
    const titles = [...(fixture.nativeElement as HTMLElement).querySelectorAll('h2')].map((h) =>
      h.textContent?.trim(),
    );
    expect(titles).toEqual(['Genesis', 'Romans']);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('2 notes');
  });

  it('shows the Bible boards on the Boards tab and remembers the tab', () => {
    const fixture = create();
    fixture.componentInstance.setTab('boards');
    fixture.detectChanges();

    const req = http.expectOne(
      (r) => r.url === `${base}/api/boards` && r.params.get('kind') === 'board',
    );
    expect(req.request.params.get('workspace')).toBe('bible');
    req.flush([]);
    expect(localStorage.getItem('bibleBoardsTab')).toBe('boards');
  });
});
