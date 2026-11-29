import { Injectable, signal } from '@angular/core';

export type Workspace = 'bible' | 'library';

const COLLAPSED_KEY = 'sidebarCollapsed';
const WORKSPACE_KEY = 'workspace';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Remembering layout choices is a convenience only.
  }
}

function readWorkspace(): Workspace | null {
  const saved = read(WORKSPACE_KEY);
  return saved === 'bible' || saved === 'library' ? saved : null;
}

// App-wide layout state shared by the shell and the pages.
@Injectable({ providedIn: 'root' })
export class Layout {
  // Desktop sidebar shows icons only.
  readonly sidebarCollapsed = signal(read(COLLAPSED_KEY) === 'true');

  // The current page uses the whole area next to the sidebar (e.g. a canvas)
  // instead of the centred reading column.
  readonly fullBleed = signal(false);

  // Bible or Library; decides which section the sidebar and dock show.
  readonly workspace = signal<Workspace>(readWorkspace() ?? 'bible');

  // Whether the user has picked a workspace before; if not, start on /home.
  hasChosenWorkspace(): boolean {
    return readWorkspace() !== null;
  }

  setWorkspace(workspace: Workspace) {
    this.workspace.set(workspace);
    write(WORKSPACE_KEY, workspace);
  }

  toggleSidebar() {
    const next = !this.sidebarCollapsed();
    this.sidebarCollapsed.set(next);
    write(COLLAPSED_KEY, String(next));
  }
}
