import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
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
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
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
});
