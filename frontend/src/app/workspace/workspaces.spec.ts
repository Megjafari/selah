import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { routes } from '../app.routes';
import { App } from '../app';
import { Auth } from '../auth/auth';
import { Layout } from '../layout/layout';
import { WorkspaceHome } from './workspace-home';

@Component({ template: '' })
class Blank {}

// Replace every page with a blank one so only routing and the shell are tested.
const testRoutes = routes.map((r) => (r.component ? { ...r, component: Blank } : r));

describe('Workspaces', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(testRoutes),
        { provide: Auth, useValue: { isLoggedIn: () => true, logout: () => {} } },
      ],
    });
  });

  it('starts on the chooser the first time', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/');
    expect(TestBed.inject(Router).url).toBe('/home');
  });

  it('opens the workspace used last', async () => {
    localStorage.setItem('workspace', 'library');
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/');
    expect(TestBed.inject(Router).url).toBe('/library');
  });

  it('switches the sidebar to the workspace of the page that opens', async () => {
    const harness = await RouterTestingHarness.create();
    TestBed.createComponent(App);
    const layout = TestBed.inject(Layout);

    await harness.navigateByUrl('/library/books');
    expect(layout.workspace()).toBe('library');

    await harness.navigateByUrl('/reader');
    expect(layout.workspace()).toBe('bible');
    expect(localStorage.getItem('workspace')).toBe('bible');
  });

  it('keeps the workspace on shared pages', async () => {
    const harness = await RouterTestingHarness.create();
    TestBed.createComponent(App);
    const layout = TestBed.inject(Layout);

    await harness.navigateByUrl('/library');
    await harness.navigateByUrl('/boards');
    await harness.navigateByUrl('/settings');
    expect(layout.workspace()).toBe('library');
  });

  it('shows the menu of the current workspace in the sidebar', async () => {
    const harness = await RouterTestingHarness.create();
    const fixture = TestBed.createComponent(App);
    await harness.navigateByUrl('/library');
    fixture.detectChanges();
    const sidebar =
      (fixture.nativeElement as HTMLElement).querySelector('aside')!.textContent ?? '';

    expect(sidebar).toContain('Books');
    expect(sidebar).toContain('Shared Canvas');
    expect(sidebar).not.toContain('Highlights');
  });

  it('redirects the old /profile link to /settings', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/profile');
    expect(TestBed.inject(Router).url).toBe('/settings');
  });
});

describe('WorkspaceHome', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('remembers the choice and opens that overview', () => {
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(WorkspaceHome);
    fixture.detectChanges();

    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll('button');
    expect(buttons[1].textContent).toContain('Selah Library');
    buttons[1].click();

    expect(TestBed.inject(Layout).workspace()).toBe('library');
    expect(localStorage.getItem('workspace')).toBe('library');
    expect(navigate).toHaveBeenCalledWith('/library');
  });

  it('greets the user and shows what waits in each workspace', () => {
    localStorage.setItem('lastRead', JSON.stringify({ book: 'JHN', chapter: 3 }));
    const fixture = TestBed.createComponent(WorkspaceHome);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const root = fixture.nativeElement as HTMLElement;

    http
      .expectOne((r) => r.url.endsWith('/api/account'))
      .flush({ username: 'anna', name: 'Anna Berg' });
    http.expectOne((r) => r.url.endsWith('/api/plans')).flush([]);
    http
      .expectOne((r) => r.url.endsWith('/api/readingprogress/full-stats'))
      .flush({ wholeBible: { chaptersRead: 12, totalChapters: 1189, chapterPercent: 1 } });
    http
      .expectOne((r) => r.url.endsWith('/api/library/books'))
      .flush([
        { id: 1, title: 'Orthodoxy', status: 'reading', coverId: null, coverUrl: null },
        {
          id: 2,
          title: 'Confessions',
          status: 'finished',
          finishedAt: `${new Date().getFullYear()}-02-01`,
        },
      ]);
    fixture.detectChanges();

    expect(root.querySelector('h1')!.textContent).toMatch(/^Good \w+, Anna$/);
    const bible = root.querySelector('[data-workspace="bible"]')!.textContent!;
    expect(bible).toContain('John 3');
    expect(bible).toContain('12 of 1189 chapters read');
    const library = root.querySelector('[data-workspace="library"]')!.textContent!;
    expect(library).toContain('Orthodoxy');
    expect(library).toContain('2 on your shelves');
    expect(library).toContain('1 finished');
    expect(root.querySelectorAll('[data-workspace="library"] .cover').length).toBe(1);
  });

  it('still offers both workspaces when nothing can be loaded', () => {
    const fixture = TestBed.createComponent(WorkspaceHome);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    for (const req of http.match(() => true)) req.flush('', { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('h1')!.textContent).toMatch(/^Good \w+$/);
    expect(root.querySelectorAll('.workspace').length).toBe(2);
    expect(root.querySelector('.lines')).toBeNull();
  });
});
