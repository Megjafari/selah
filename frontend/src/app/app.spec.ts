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
});
