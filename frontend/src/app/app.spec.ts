import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { Layout } from './layout/layout';

describe('App', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('should create', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('toggles the sidebar with Ctrl/Cmd+B and remembers it', () => {
    const fixture = TestBed.createComponent(App);
    const layout = TestBed.inject(Layout);
    expect(layout.sidebarCollapsed()).toBe(false);

    fixture.componentInstance.onKeydown(new KeyboardEvent('keydown', { key: 'b', metaKey: true }));

    expect(layout.sidebarCollapsed()).toBe(true);
    expect(localStorage.getItem('sidebarCollapsed')).toBe('true');
  });

  it('leaves Ctrl/Cmd+B alone while typing', () => {
    const fixture = TestBed.createComponent(App);
    const layout = TestBed.inject(Layout);
    const textarea = document.createElement('textarea');
    document.body.appendChild(textarea);
    const event = new KeyboardEvent('keydown', { key: 'b', ctrlKey: true, bubbles: true });
    Object.defineProperty(event, 'target', { value: textarea });

    fixture.componentInstance.onKeydown(event);

    expect(layout.sidebarCollapsed()).toBe(false);
    textarea.remove();
  });

  describe('with the sidebar collapsed', () => {
    function createCollapsed() {
      localStorage.setItem('accessToken', 'token');
      localStorage.setItem('sidebarCollapsed', 'true');
      const fixture = TestBed.createComponent(App);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      const aside = () => el.querySelector('aside')!;
      const hover = (type: 'mouseenter' | 'mouseleave', ms: number) => {
        aside().dispatchEvent(new MouseEvent(type));
        vi.advanceTimersByTime(ms);
        fixture.detectChanges();
      };
      return {
        fixture,
        el,
        aside,
        hover,
        app: fixture.componentInstance,
        layout: TestBed.inject(Layout),
      };
    }

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('shows icons only, as before', () => {
      const { aside, el } = createCollapsed();

      expect(aside().classList).toContain('sidebar-collapsed');
      expect(aside().classList).not.toContain('sidebar-peek');
      expect(el.querySelector('.sidebar-placeholder')).toBeNull();
    });

    it('slides out over the page while hovered and back when the pointer leaves', () => {
      const { aside, hover, el, layout } = createCollapsed();

      hover('mouseenter', 200);
      expect(aside().classList).not.toContain('sidebar-collapsed');
      expect(aside().classList).toContain('sidebar-peek');
      expect(el.querySelector('.sidebar-placeholder')).not.toBeNull();
      expect(layout.sidebarCollapsed()).toBe(true);

      hover('mouseleave', 400);
      expect(aside().classList).toContain('sidebar-collapsed');
      expect(aside().classList).not.toContain('sidebar-peek');
    });

    it('stays out when the pointer comes back while it rolls up', () => {
      const { aside, hover } = createCollapsed();
      hover('mouseenter', 200);

      hover('mouseleave', 200);
      expect(aside().classList).toContain('sidebar-peek-closing');
      hover('mouseenter', 400);

      expect(aside().classList).toContain('sidebar-peek');
      expect(aside().classList).not.toContain('sidebar-peek-closing');
    });

    it('animates the width only when opened for good', () => {
      const { aside, hover, fixture } = createCollapsed();
      hover('mouseenter', 200);
      expect(aside().classList).not.toContain('sidebar-animate');

      aside().querySelector<HTMLButtonElement>('button[aria-label="Expand sidebar"]')!.click();
      fixture.detectChanges();
      expect(aside().classList).toContain('sidebar-animate');
    });

    it('does not open when the pointer only passes over it', () => {
      const { aside, hover } = createCollapsed();

      hover('mouseenter', 50);
      hover('mouseleave', 400);

      expect(aside().classList).not.toContain('sidebar-peek');
    });

    it('opens for good when the sidebar button is clicked', () => {
      const { aside, hover, fixture, layout } = createCollapsed();
      hover('mouseenter', 200);

      aside().querySelector<HTMLButtonElement>('button[aria-label="Expand sidebar"]')!.click();
      fixture.detectChanges();

      expect(layout.sidebarCollapsed()).toBe(false);
      expect(localStorage.getItem('sidebarCollapsed')).toBe('false');
      expect(aside().classList).not.toContain('sidebar-peek');
      expect(aside().classList).not.toContain('sidebar-collapsed');
    });

    it('closes the slid-out sidebar with Escape', () => {
      const { aside, hover, fixture, app } = createCollapsed();
      hover('mouseenter', 200);

      app.onKeydown(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();

      expect(aside().classList).toContain('sidebar-collapsed');
    });
  });
});
