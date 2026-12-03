import { Component, HostListener, computed, inject, signal } from '@angular/core';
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
import { Logo } from './brand/logo';
import { Theme } from './layout/theme';
import { SETTINGS_ITEM, SPACE_ITEMS, WORKSPACES } from './layout/workspaces';
import { ConfirmDialog } from './layout/confirm';

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    NavIcon,
    NgTemplateOutlet,
    Logo,
    ConfirmDialog,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected auth = inject(Auth);
  protected layout = inject(Layout);
  // Applies the saved theme (or the computer's) and keeps following it.
  private theme = inject(Theme);
  private router = inject(Router);

  readonly workspaces = [WORKSPACES.bible, WORKSPACES.library];
  readonly spaceItems = SPACE_ITEMS;
  readonly settingsItem = SETTINGS_ITEM;

  current = computed(() => WORKSPACES[this.layout.workspace()]);
  switcherOpen = signal(false);

  // A collapsed sidebar slides out for a moment while hovered ("peek").
  peeking = signal(false);
  // Rolling back in before the sidebar returns to icons.
  peekClosing = signal(false);
  // A real open/close (not a hover) animates the width.
  animating = signal(false);
  private animateTimer: ReturnType<typeof setTimeout> | undefined;
  // Icons only: collapsed and not peeking.
  compact = computed(() => this.layout.sidebarCollapsed() && !this.peeking());
  private peekTimer: ReturnType<typeof setTimeout> | undefined;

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

  // A short delay so passing over the rail on the way elsewhere does not open it.
  peekSoon() {
    if (!this.layout.sidebarCollapsed()) return;
    clearTimeout(this.peekTimer);
    if (this.peeking()) {
      // Back in before it finished rolling up: stay open.
      this.peekClosing.set(false);
      return;
    }
    this.peekTimer = setTimeout(() => this.peeking.set(true), 90);
  }

  unpeekSoon() {
    clearTimeout(this.peekTimer);
    if (!this.peeking()) return;
    this.peekTimer = setTimeout(() => {
      this.switcherOpen.set(false);
      this.peekClosing.set(true);
      this.peekTimer = setTimeout(() => this.endPeek(), 120);
    }, 180);
  }

  private endPeek() {
    clearTimeout(this.peekTimer);
    this.peeking.set(false);
    this.peekClosing.set(false);
  }

  // The sidebar button opens or closes the sidebar for good.
  toggleSidebar() {
    this.endPeek();
    this.animating.set(true);
    clearTimeout(this.animateTimer);
    this.animateTimer = setTimeout(() => this.animating.set(false), 200);
    this.layout.toggleSidebar();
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
      this.endPeek();
      return;
    }
    if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return;
    if (event.key.toLowerCase() !== 'b') return;
    const target = event.target as HTMLElement | null;
    if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    event.preventDefault();
    this.toggleSidebar();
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
