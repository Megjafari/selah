import { Injectable, signal } from '@angular/core';

export type ThemePreference = 'light' | 'dark' | 'system';

const KEY = 'theme';
// Browser chrome on phones (address bar) in each mode.
const CHROME = { light: '#ede6d6', dark: '#1a1613' };

function readPreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch {
    return 'system';
  }
}

// Light, dark or the computer's own setting (the default). With "system",
// the app follows the computer live, also while it is open.
@Injectable({ providedIn: 'root' })
export class Theme {
  readonly preference = signal<ThemePreference>(readPreference());
  readonly dark = signal(false);

  private media =
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;

  constructor() {
    this.apply();
    this.media?.addEventListener?.('change', () => {
      if (this.preference() === 'system') this.apply();
    });
  }

  set(preference: ThemePreference) {
    this.preference.set(preference);
    try {
      if (preference === 'system') localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, preference);
    } catch {
      // The choice still applies for this visit.
    }
    this.apply();
  }

  private apply() {
    const preference = this.preference();
    const dark = preference === 'dark' || (preference === 'system' && !!this.media?.matches);
    this.dark.set(dark);
    document.documentElement.classList.toggle('dark', dark);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', dark ? CHROME.dark : CHROME.light);
  }
}
