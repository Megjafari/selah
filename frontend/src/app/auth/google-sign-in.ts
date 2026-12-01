import {
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  inject,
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

const SCRIPT_URL = 'https://accounts.google.com/gsi/client';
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

// "Continue with Google": Google's own button. It hands us an ID token,
// which the API checks with Google before signing the user in.
// Shows nothing while no Google client id is configured.
@Component({
  selector: 'app-google-sign-in',
  template: `
    @if (enabled) {
      <div class="space-y-2">
        <div #button class="flex justify-center min-h-[44px]"></div>
        @if (busy()) {
          <p class="text-sm text-center" style="color: var(--color-muted)">Signing in…</p>
        }
        @if (error()) {
          <p class="text-sm text-center" role="alert" style="color: #c0392b">{{ error() }}</p>
        }
      </div>
    }
  `,
})
export class GoogleSignIn implements OnDestroy {
  private auth = inject(Auth);

  signedIn = output<void>();

  readonly enabled = !!environment.googleClientId;
  busy = signal(false);
  error = signal('');

  private button = viewChild<ElementRef<HTMLElement>>('button');
  private destroyed = false;

  constructor() {
    afterNextRender(() => {
      if (this.enabled) this.render();
    });
  }

  ngOnDestroy() {
    this.destroyed = true;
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
    const dark = document.documentElement.classList.contains('dark');
    id.renderButton(host, {
      type: 'standard',
      theme: dark ? 'filled_black' : 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'pill',
      logo_alignment: 'left',
      width: Math.min(Math.max(host.clientWidth, 200), 400),
    });
  }

  private onCredential(credential: string | undefined) {
    if (!credential) {
      this.error.set('Google sign-in was cancelled.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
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
