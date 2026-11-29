import { Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  ActivatedRouteSnapshot,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import { filter } from 'rxjs';
import { Auth } from './auth/auth';
import { Layout, Workspace } from './layout/layout';
import { NavIcon } from './layout/nav-icon';
import { SETTINGS_ITEM, SPACE_ITEMS, WORKSPACES } from './layout/workspaces';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NavIcon, NgTemplateOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  protected auth = inject(Auth);
  protected layout = inject(Layout);
  private router = inject(Router);

  readonly workspaces = [WORKSPACES.bible, WORKSPACES.library];
  readonly spaceItems = SPACE_ITEMS;
  readonly settingsItem = SETTINGS_ITEM;

  current = computed(() => WORKSPACES[this.layout.workspace()]);
  switcherOpen = signal(false);

  // /home is the chooser itself; no workspace menu there on mobile.
  private url = toSignal(
    this.router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd)),
  );
  onChooser = computed(() => this.url()?.urlAfterRedirects === '/home');

  constructor() {
    // Opening a Bible or Library page switches the sidebar to that workspace.
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(() => {
        const workspace = deepestWorkspace(this.router.routerState.snapshot.root);
        if (workspace && workspace !== this.layout.workspace()) {
          this.layout.setWorkspace(workspace);
        }
        this.switcherOpen.set(false);
      });
  }

  ngOnInit() {
    const dark = localStorage.getItem('theme') === 'dark';
    document.documentElement.classList.toggle('dark', dark);
  }

  switchTo(workspace: Workspace) {
    this.switcherOpen.set(false);
    this.layout.setWorkspace(workspace);
    this.router.navigateByUrl(WORKSPACES[workspace].overview);
  }

  // Ctrl/Cmd + B collapses or expands the sidebar (as in VS Code), except
  // while typing, where it may mean bold.
  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      this.switcherOpen.set(false);
      return;
    }
    if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return;
    if (event.key.toLowerCase() !== 'b') return;
    const target = event.target as HTMLElement | null;
    if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    event.preventDefault();
    this.layout.toggleSidebar();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    if (!(event.target as HTMLElement | null)?.closest?.('.workspace-switcher')) {
      this.switcherOpen.set(false);
    }
  }
}

function deepestWorkspace(route: ActivatedRouteSnapshot): Workspace | null {
  let node: ActivatedRouteSnapshot | null = route;
  let found: Workspace | null = null;
  while (node) {
    found = (node.data?.['workspace'] as Workspace | undefined) ?? found;
    node = node.firstChild;
  }
  return found;
}
