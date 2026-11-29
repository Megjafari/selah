import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Layout, Workspace } from '../layout/layout';
import { NavIcon } from '../layout/nav-icon';
import { WORKSPACES } from '../layout/workspaces';

// /home: pick Selah Bible or Selah Library.
@Component({
  selector: 'app-workspace-home',
  imports: [NavIcon],
  template: `
    <div class="space-y-8 py-4">
      <header class="space-y-2">
        <h1 class="text-4xl font-bold">selah.</h1>
        <p style="color: var(--color-muted)">Where do you want to go?</p>
      </header>

      <div class="grid gap-4 sm:grid-cols-2">
        @for (ws of options; track ws.id) {
          <button
            type="button"
            (click)="open(ws.id)"
            class="workspace-card text-left rounded-2xl p-6 space-y-3"
            [class.workspace-card-current]="chosen && layout.workspace() === ws.id"
          >
            <span
              class="workspace-icon inline-flex items-center justify-center rounded-xl w-12 h-12"
            >
              <app-nav-icon [name]="ws.icon" [size]="26" />
            </span>
            <span class="block text-2xl font-bold">Selah {{ ws.label }}</span>
            <span class="block leading-relaxed" style="color: var(--color-muted)">{{
              ws.tagline
            }}</span>
          </button>
        }
      </div>
    </div>
  `,
  styles: `
    .workspace-card {
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      transition:
        transform 120ms ease,
        box-shadow 120ms ease;
    }
    .workspace-card:hover {
      transform: translateY(-2px);
      box-shadow: 0 8px 24px rgb(0 0 0 / 0.1);
    }
    .workspace-card:focus-visible,
    .workspace-card-current {
      outline: 2px solid var(--color-accent);
      outline-offset: 2px;
    }
    .workspace-icon {
      background: var(--color-bg);
      color: var(--color-accent);
    }
    @media (prefers-reduced-motion: reduce) {
      .workspace-card {
        transition: none;
      }
      .workspace-card:hover {
        transform: none;
      }
    }
  `,
})
export class WorkspaceHome {
  protected layout = inject(Layout);
  private router = inject(Router);

  readonly options = [WORKSPACES.bible, WORKSPACES.library];
  // Only mark a card as current once the user has actually picked one.
  readonly chosen = this.layout.hasChosenWorkspace();

  open(workspace: Workspace) {
    this.layout.setWorkspace(workspace);
    this.router.navigateByUrl(WORKSPACES[workspace].overview);
  }
}
