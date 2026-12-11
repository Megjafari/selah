import { Component, input, output } from '@angular/core';

export type Tool =
  | 'select'
  | 'hand'
  | 'rectangle'
  | 'ellipse'
  | 'diamond'
  | 'arrow'
  | 'draw'
  | 'text';

interface ToolButton {
  tool: Tool;
  label: string;
  key: string;
}

// The tools along the top of the canvas, with undo and redo.
@Component({
  selector: 'app-canvas-toolbar',
  host: { class: 'canvas-toolbar-host' },
  template: `
    <div
      class="canvas-panel flex items-center gap-0.5 p-1"
      role="toolbar"
      aria-label="Canvas tools"
    >
      @for (b of buttons; track b.tool) {
        <button
          type="button"
          class="canvas-icon-button"
          [class.canvas-icon-button-on]="tool() === b.tool"
          [attr.aria-pressed]="tool() === b.tool"
          [attr.aria-label]="b.label"
          [title]="b.label + ' (' + b.key + ')'"
          (click)="toolChange.emit(b.tool)"
        >
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            @switch (b.tool) {
              @case ('select') {
                <path d="M5 3l14 8-6 2-3 6z" />
              }
              @case ('hand') {
                <path
                  d="M8 13V5.5a1.5 1.5 0 013 0V12m0-6.5a1.5 1.5 0 013 0V12m0-5a1.5 1.5 0 013 0v7a6 6 0 01-6 6h-1a6 6 0 01-5-2.7L4.6 15a1.5 1.5 0 012.4-1.8L8 14.5"
                />
              }
              @case ('rectangle') {
                <rect x="4" y="6" width="16" height="12" rx="1.5" />
              }
              @case ('ellipse') {
                <ellipse cx="12" cy="12" rx="8.5" ry="6.5" />
              }
              @case ('diamond') {
                <path d="M12 3.5l8.5 8.5-8.5 8.5L3.5 12z" />
              }
              @case ('arrow') {
                <path d="M5 19L19 5M10 5h9v9" />
              }
              @case ('draw') {
                <path d="M4 20l1.2-4.4L16 4.8a2 2 0 012.8 0l.4.4a2 2 0 010 2.8L8.4 18.8z" />
                <path d="M14.5 6.5l3 3" />
              }
              @case ('text') {
                <path d="M5 6V4.5h14V6M12 4.5v15M9 19.5h6" />
              }
            }
          </svg>
        </button>
      }

      <span class="canvas-divider" aria-hidden="true"></span>

      <button
        type="button"
        class="canvas-icon-button"
        [disabled]="!canUndo()"
        aria-label="Undo"
        title="Undo (⌘/Ctrl + Z)"
        (click)="undo.emit()"
      >
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M9 7L4 12l5 5M4 12h11a5 5 0 010 10h-2" />
        </svg>
      </button>
      <button
        type="button"
        class="canvas-icon-button"
        [disabled]="!canRedo()"
        aria-label="Redo"
        title="Redo (⌘/Ctrl + Shift + Z)"
        (click)="redo.emit()"
      >
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M15 7l5 5-5 5M20 12H9a5 5 0 000 10h2" />
        </svg>
      </button>
    </div>
  `,
})
export class CanvasToolbar {
  tool = input.required<Tool>();
  canUndo = input(false);
  canRedo = input(false);

  toolChange = output<Tool>();
  undo = output<void>();
  redo = output<void>();

  readonly buttons: ToolButton[] = [
    { tool: 'select', label: 'Select', key: 'V' },
    { tool: 'hand', label: 'Move around', key: 'H' },
    { tool: 'rectangle', label: 'Rectangle', key: 'R' },
    { tool: 'ellipse', label: 'Ellipse', key: 'O' },
    { tool: 'diamond', label: 'Diamond', key: 'D' },
    { tool: 'arrow', label: 'Arrow', key: 'A' },
    { tool: 'draw', label: 'Pen', key: 'P' },
    { tool: 'text', label: 'Text', key: 'T' },
  ];
}
