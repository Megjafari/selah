import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Auth } from './auth/auth';
import { Layout } from './layout/layout';
import { NavIcon, NavIconName } from './layout/nav-icon';

interface NavItem {
  path: string;
  label: string;
  icon: NavIconName;
  exact?: boolean;
}

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NavIcon],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  protected auth = inject(Auth);
  protected layout = inject(Layout);
  private router = inject(Router);

  isDark = signal(false);

  readonly navItems: NavItem[] = [
    { path: '/', label: 'Home', icon: 'home', exact: true },
    { path: '/reader', label: 'Reader', icon: 'reader' },
    { path: '/notes', label: 'Notes', icon: 'notes' },
    { path: '/boards', label: 'Boards', icon: 'boards' },
    { path: '/history', label: 'History', icon: 'history' },
    { path: '/profile', label: 'Profile', icon: 'profile' },
  ];

  ngOnInit() {
    const saved = localStorage.getItem('theme');
    const dark = saved === 'dark';
    this.isDark.set(dark);
    this.applyTheme(dark);
  }

  // Ctrl/Cmd + B collapses or expands the sidebar (as in VS Code), except
  // while typing, where it may mean bold.
  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent) {
    if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return;
    if (event.key.toLowerCase() !== 'b') return;
    const target = event.target as HTMLElement | null;
    if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    event.preventDefault();
    this.layout.toggleSidebar();
  }

  toggleTheme() {
    const next = !this.isDark();
    this.isDark.set(next);
    localStorage.setItem('theme', next ? 'dark' : 'light');
    this.applyTheme(next);
  }

  private applyTheme(dark: boolean) {
    document.documentElement.classList.toggle('dark', dark);
  }

  logout() {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
