import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Layout, Workspace } from '../layout/layout';
import { NavIcon } from '../layout/nav-icon';
import { WORKSPACES } from '../layout/workspaces';
import { Logo } from '../brand/logo';

// /home: what "selah" means, then pick Selah Bible or Selah Library.
@Component({
  selector: 'app-workspace-home',
  imports: [NavIcon, Logo],
  template: `
    <div class="space-y-8 py-4">
      <section
        class="meaning rounded-2xl px-6 py-10 sm:px-12 sm:py-14 text-center"
        aria-labelledby="meaning-title"
      >
        <app-logo class="meaning-mark" [size]="64" />
        <h1 id="meaning-title" class="meaning-word">Selah</h1>
        <p class="meaning-origin">
          Origin: Hebrew (from the Psalms)<br />
          Pronunciation: say-lah
        </p>

        <p class="meaning-lead">“Pause, and rest in God’s presence.”</p>
        <p class="meaning-body">
          In the Psalms, selah marks a stop in the song: a moment of stillness to breathe, to
          reflect, and to let God speak.
        </p>

        <span class="meaning-rule" aria-hidden="true"></span>

        <p class="meaning-body">
          In Persian,
          <span lang="fa" dir="rtl" class="meaning-farsi">سلاح</span>
          (<i>selāh</i>) means <i>weapon</i>. And God’s word is ours:
        </p>
        <blockquote class="meaning-verse">
          “the sword of the Spirit, which is the word of God.”
          <cite>Ephesians 6:17</cite>
        </blockquote>
      </section>

      <p class="text-center" style="color: var(--color-muted)">Where do you want to go?</p>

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
    .meaning {
      background: var(--meaning-bg);
      color: var(--meaning-ink);
      border: 1px solid var(--meaning-line);
    }
    .meaning-mark {
      display: flex;
      justify-content: center;
      margin-bottom: 0.75rem;
      color: var(--color-logo);
    }
    .meaning-word {
      font-size: clamp(2.75rem, 7vw, 4rem);
      font-weight: 700;
      font-style: italic;
      line-height: 1.1;
      letter-spacing: -0.01em;
    }
    .meaning-origin {
      margin-top: 1rem;
      font-size: 1.15rem;
      font-style: italic;
      line-height: 1.6;
      opacity: 0.85;
    }
    .meaning-lead {
      margin: 1.75rem auto 0;
      max-width: 34rem;
      font-size: clamp(1.35rem, 3vw, 1.65rem);
      font-style: italic;
      line-height: 1.5;
    }
    .meaning-body {
      margin: 0.75rem auto 0;
      max-width: 36rem;
      font-size: 1.15rem;
      font-style: italic;
      line-height: 1.7;
    }
    .meaning-rule {
      display: block;
      width: 3rem;
      height: 1px;
      margin: 1.75rem auto 0.5rem;
      background: currentColor;
      opacity: 0.35;
    }
    .meaning-farsi {
      font-style: normal;
      font-size: 1.15em;
      unicode-bidi: isolate;
    }
    .meaning-verse {
      margin: 0.75rem auto 0;
      max-width: 36rem;
      font-size: 1.3rem;
      font-style: italic;
      line-height: 1.6;
    }
    .meaning-verse cite {
      display: block;
      margin-top: 0.35rem;
      font-size: 0.8rem;
      font-style: normal;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      opacity: 0.75;
    }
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
