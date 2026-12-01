import { TestBed } from '@angular/core/testing';
import { Theme } from './theme';

describe('Theme', () => {
  let systemDark = false;
  let listener: (() => void) | undefined;

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    systemDark = false;
    listener = undefined;
    // jsdom has no matchMedia; stand in for the computer's setting.
    window.matchMedia = (() =>
      ({
        get matches() {
          return systemDark;
        },
        addEventListener: (_: string, fn: () => void) => (listener = fn),
      }) as unknown as MediaQueryList) as typeof window.matchMedia;
    TestBed.resetTestingModule();
  });

  it('follows the computer by default, also when it changes', () => {
    systemDark = true;
    const theme = TestBed.inject(Theme);

    expect(theme.preference()).toBe('system');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    systemDark = false;
    listener!();
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('keeps an explicit choice, regardless of the computer', () => {
    const theme = TestBed.inject(Theme);
    theme.set('dark');
    expect(localStorage.getItem('theme')).toBe('dark');
    expect(theme.dark()).toBe(true);

    systemDark = false;
    listener!();
    expect(theme.dark()).toBe(true);
  });

  it('forgets the choice when going back to system', () => {
    localStorage.setItem('theme', 'light');
    const theme = TestBed.inject(Theme);
    expect(theme.preference()).toBe('light');

    theme.set('system');
    expect(localStorage.getItem('theme')).toBeNull();
  });
});
