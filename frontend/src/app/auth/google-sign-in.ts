import {
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { environment } from '../../environments/environment';
import { Auth } from './auth';

// The parts of Google Identity Services used here.
interface GoogleId {
  initialize(config: {
    client_id: string;
    callback: (response: { credential?: string }) => void;
    ux_mode?: 'popup' | 'redirect';
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
  }): void;
  renderButton(parent: HTMLElement, options: Record<string, unknown>): void;
  disableAutoSelect(): void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

// hl=en: the button's text in English, like the rest of the app.
const SCRIPT_URL = 'https://accounts.google.com/gsi/client?hl=en';
let scriptLoading: Promise<void> | null = null;

// Loads Google's sign-in script once, the first time a button is shown.
function loadGoogleScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  scriptLoading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptLoading = null;
      reject(new Error('Could not load Google sign-in.'));
    };
    document.head.appendChild(script);
  });
  return scriptLoading;
}

// "Continue with Google". What you see is Selah's own button (fonts,
// colours and corners like the form fields, light and dark); Google's real
// button lies invisibly on top of it and takes the click, so signing in
// still goes entirely through Google. Shows nothing while no Google client
// id is configured.
//
// mode "signin": signs in with the ID token and emits signedIn.
// mode "link": emits the ID token as credential (for connecting Google to
// the signed-in account in Settings).
@Component({
  selector: 'app-google-sign-in',
  template: `
    @if (enabled) {
      <div class="space-y-2">
        <div class="google-wrap" [class.google-wrap-busy]="busy()">
          <span class="google-face" aria-hidden="true">
            <svg viewBox="0 0 48 48" width="18" height="18">
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
            </svg>
            <span>{{ busy() ? busyLabel() : label() }}</span>
          </span>
          <div #button class="google-hit"></div>
        </div>
        @if (error()) {
          <p class="text-sm text-center" role="alert" style="color: #c0392b">{{ error() }}</p>
        }
      </div>
    }
  `,
  styles: `
    .google-wrap {
      position: relative;
      height: 2.75rem;
      border-radius: 0.6rem;
      border: 1px solid var(--color-border);
      background: var(--color-bg);
      transition:
        background-color 120ms ease,
        border-color 120ms ease;
    }
    .google-wrap:hover {
      border-color: color-mix(in srgb, var(--color-text) 35%, var(--color-border));
    }
    .google-wrap:focus-within {
      outline: 2px solid var(--color-accent);
      outline-offset: 2px;
    }
    .google-wrap-busy {
      opacity: 0.7;
    }
    .google-face {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.65rem;
      font-weight: 600;
      color: var(--color-text);
      pointer-events: none;
    }
    /* Google's button: invisible, covering ours, so it gets the click. */
    .google-hit {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      opacity: 0.001;
    }
    @media (prefers-reduced-motion: reduce) {
      .google-wrap {
        transition: none;
      }
    }
  `,
})
export class GoogleSignIn implements OnDestroy {
  private auth = inject(Auth);

  mode = input<'signin' | 'link'>('signin');
  label = input('Continue with Google');
  busyLabel = input('Signing in…');

  signedIn = output<void>();
  credential = output<string>();

  readonly enabled = !!environment.googleClientId;
  busy = signal(false);
  error = signal('');

  private button = viewChild<ElementRef<HTMLElement>>('button');
  private destroyed = false;
  private resizeWatcher: ResizeObserver | undefined;
  private lastWidth = 0;

  constructor() {
    afterNextRender(() => {
      if (this.enabled) this.render();
    });
  }

  ngOnDestroy() {
    this.destroyed = true;
    this.resizeWatcher?.disconnect();
  }

  private async render() {
    try {
      await loadGoogleScript();
    } catch {
      this.error.set('Google sign-in could not load. Check your connection and try again.');
      return;
    }
    const host = this.button()?.nativeElement;
    const id = window.google?.accounts.id;
    if (this.destroyed || !host || !id) return;

    id.initialize({
      client_id: environment.googleClientId,
      callback: (response) => this.onCredential(response.credential),
      ux_mode: 'popup',
      auto_select: false,
      cancel_on_tap_outside: true,
    });
    this.drawButton(host, id);

    // Keep Google's button as wide as ours when the page resizes.
    if (typeof ResizeObserver === 'undefined') return;
    this.resizeWatcher = new ResizeObserver(() => {
      if (Math.abs(host.clientWidth - this.lastWidth) > 4) this.drawButton(host, id);
    });
    this.resizeWatcher.observe(host);
  }

  private drawButton(host: HTMLElement, id: GoogleId) {
    this.lastWidth = host.clientWidth;
    host.replaceChildren();
    id.renderButton(host, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      locale: 'en',
      width: Math.min(Math.max(host.clientWidth, 200), 400),
    });
  }

  private onCredential(credential: string | undefined) {
    if (!credential) {
      this.error.set('Google sign-in was cancelled.');
      return;
    }
    this.error.set('');
    if (this.mode() === 'link') {
      this.credential.emit(credential);
      return;
    }
    this.busy.set(true);
    this.auth.loginWithGoogle(credential).subscribe({
      next: () => {
        this.busy.set(false);
        this.signedIn.emit();
      },
      error: (err) => {
        this.busy.set(false);
        const message = typeof err?.error === 'string' && err.error.length < 200 ? err.error : '';
        this.error.set(message || 'Google sign-in failed. Try again.');
      },
    });
  }
}
