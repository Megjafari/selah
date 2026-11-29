import { Injectable, signal } from '@angular/core';

const COLLAPSED_KEY = 'sidebarCollapsed';

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === 'true';
  } catch {
    return false;
  }
}

// App-wide layout state shared by the shell and the pages.
@Injectable({ providedIn: 'root' })
export class Layout {
  // Desktop sidebar shows icons only.
  readonly sidebarCollapsed = signal(readCollapsed());

  // The current page uses the whole area next to the sidebar (e.g. a canvas)
  // instead of the centred reading column.
  readonly fullBleed = signal(false);

  toggleSidebar() {
    const next = !this.sidebarCollapsed();
    this.sidebarCollapsed.set(next);
    try {
      localStorage.setItem(COLLAPSED_KEY, String(next));
    } catch {
      // Remembering the choice is a convenience only.
    }
  }
}
