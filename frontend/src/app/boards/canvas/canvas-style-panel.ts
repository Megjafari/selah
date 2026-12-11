import { Component, input, output } from '@angular/core';
import {
  COLORS,
  COLOR_LABEL,
  ColorName,
  ElementStyle,
  FILLS,
  FillName,
  FontSize,
  StrokeStyle,
  StrokeWidth,
  TextAlign,
  fillVar,
  strokeVar,
} from './canvas-elements';

interface Width {
  value: StrokeWidth;
  label: string;
  // Line width in the button's picture.
  icon: number;
}

// Colour, fill, line and text size for new elements or the selected ones.
@Component({
  selector: 'app-canvas-style-panel',
  template: `
    <div class="canvas-panel p-3 space-y-3 w-52" role="group" aria-label="Style">
      <fieldset>
        <legend class="canvas-legend">{{ showFill() && !pen() ? 'Line' : 'Colour' }}</legend>
        <div class="flex flex-wrap gap-1.5">
          @for (c of colors; track c) {
            <button
              type="button"
              class="canvas-swatch"
              [class.canvas-swatch-on]="value().stroke === c"
              [style.background]="strokeVar(c)"
              [attr.aria-label]="colorLabel[c]"
              [attr.aria-pressed]="value().stroke === c"
              [title]="colorLabel[c]"
              (click)="change.emit({ stroke: c })"
            ></button>
          }
        </div>
      </fieldset>

      @if (showFill()) {
        <fieldset>
          <legend class="canvas-legend">Fill</legend>
          <div class="flex flex-wrap gap-1.5">
            @for (f of fills; track f) {
              <button
                type="button"
                class="canvas-swatch"
                [class.canvas-swatch-on]="value().fill === f"
                [class.canvas-swatch-none]="f === 'none'"
                [style.background]="fillVar(f)"
                [attr.aria-label]="f === 'none' ? 'No fill' : colorLabel[f] + ' fill'"
                [attr.aria-pressed]="value().fill === f"
                [title]="f === 'none' ? 'No fill' : colorLabel[f]"
                (click)="change.emit({ fill: f })"
              ></button>
            }
          </div>
        </fieldset>
      }

      @if (showFill() || showLine() || pen()) {
        <fieldset>
          <legend class="canvas-legend">Thickness</legend>
          <div class="canvas-segmented">
            @for (w of pen() ? penWidths : widths; track w.value) {
              <button
                type="button"
                [class.canvas-seg-on]="value().strokeWidth === w.value"
                [attr.aria-pressed]="value().strokeWidth === w.value"
                [attr.aria-label]="w.label"
                [title]="w.label"
                (click)="change.emit({ strokeWidth: w.value })"
              >
                <svg viewBox="0 0 24 12" width="24" height="12" aria-hidden="true">
                  <line
                    x1="3"
                    y1="6"
                    x2="21"
                    y2="6"
                    stroke="currentColor"
                    [attr.stroke-width]="w.icon"
                    stroke-linecap="round"
                  />
                </svg>
              </button>
            }
          </div>
        </fieldset>
      }

      @if (showFill() || showLine()) {
        <fieldset>
          <legend class="canvas-legend">Line style</legend>
          <div class="canvas-segmented">
            @for (s of strokeStyles; track s.value) {
              <button
                type="button"
                [class.canvas-seg-on]="value().strokeStyle === s.value"
                [attr.aria-pressed]="value().strokeStyle === s.value"
                [attr.aria-label]="s.label"
                [title]="s.label"
                (click)="change.emit({ strokeStyle: s.value })"
              >
                <svg viewBox="0 0 24 12" width="24" height="12" aria-hidden="true">
                  <line
                    x1="3"
                    y1="6"
                    x2="21"
                    y2="6"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    [attr.stroke-dasharray]="s.dash"
                  />
                </svg>
              </button>
            }
          </div>
        </fieldset>
      }

      @if (!pen()) {
        <fieldset>
          <legend class="canvas-legend">Text size</legend>
          <div class="canvas-segmented">
            @for (f of fontSizes; track f.value) {
              <button
                type="button"
                [class.canvas-seg-on]="value().fontSize === f.value && !value().fontPx"
                [attr.aria-pressed]="value().fontSize === f.value && !value().fontPx"
                [attr.aria-label]="f.label"
                [title]="f.label"
                (click)="change.emit({ fontSize: f.value })"
              >
                {{ f.short }}
              </button>
            }
          </div>
        </fieldset>

        <fieldset>
          <legend class="canvas-legend">Align text</legend>
          <div class="canvas-segmented">
            @for (a of aligns; track a.value) {
              <button
                type="button"
                [class.canvas-seg-on]="align() === a.value"
                [attr.aria-pressed]="align() === a.value"
                [attr.aria-label]="a.label"
                [title]="a.label"
                (click)="change.emit({ textAlign: a.value })"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="18"
                  height="18"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  aria-hidden="true"
                >
                  <path [attr.d]="a.path" />
                </svg>
              </button>
            }
          </div>
        </fieldset>
      }

      @if (hasSelection()) {
        <fieldset>
          <legend class="canvas-legend">Arrange</legend>
          <div class="grid grid-cols-2 gap-1">
            <button
              type="button"
              class="canvas-text-button"
              (click)="arrange.emit('back')"
              title="Send to back"
            >
              To back
            </button>
            <button
              type="button"
              class="canvas-text-button"
              (click)="arrange.emit('front')"
              title="Bring to front"
            >
              To front
            </button>
            <button
              type="button"
              class="canvas-text-button"
              (click)="duplicate.emit()"
              title="Duplicate (⌘/Ctrl + D)"
            >
              Duplicate
            </button>
            <button
              type="button"
              class="canvas-text-button"
              (click)="remove.emit()"
              title="Delete (Delete)"
            >
              Delete
            </button>
          </div>
        </fieldset>
      }
    </div>
  `,
})
export class CanvasStylePanel {
  // fontPx: a text size made by scaling a text box, which none of S/M/L/XL is.
  value = input.required<ElementStyle & { fontPx?: number }>();
  showFill = input(true);
  // Thickness and line style without fill, for arrows.
  showLine = input(false);
  // Only pen strokes: colour and the pen's thicknesses, no text options.
  pen = input(false);
  // How text lines up now (the default depends on text box or shape).
  align = input<TextAlign>('left');
  hasSelection = input(false);

  change = output<Partial<ElementStyle>>();
  arrange = output<'front' | 'back'>();
  duplicate = output<void>();
  remove = output<void>();

  readonly colors = COLORS;
  readonly fills = FILLS;
  readonly colorLabel = COLOR_LABEL;
  readonly strokeVar = (c: ColorName) => strokeVar(c);
  readonly fillVar = (f: FillName) => fillVar(f);

  readonly widths: Width[] = [
    { value: 1, label: 'Thin', icon: 1.5 },
    { value: 2, label: 'Medium', icon: 2.5 },
    { value: 4, label: 'Thick', icon: 4.5 },
  ];
  readonly penWidths: Width[] = [
    { value: 2, label: 'Fine', icon: 1.5 },
    { value: 4, label: 'Medium', icon: 3 },
    { value: 8, label: 'Bold', icon: 5.5 },
    { value: 16, label: 'Marker', icon: 9 },
  ];
  readonly strokeStyles: { value: StrokeStyle; label: string; dash: string | null }[] = [
    { value: 'solid', label: 'Solid', dash: null },
    { value: 'dashed', label: 'Dashed', dash: '5 4' },
    { value: 'dotted', label: 'Dotted', dash: '0 4' },
  ];
  readonly aligns: { value: TextAlign; label: string; path: string }[] = [
    { value: 'left', label: 'Align left', path: 'M4 6h16M4 10h10M4 14h16M4 18h10' },
    { value: 'center', label: 'Centre', path: 'M4 6h16M7 10h10M4 14h16M7 18h10' },
    { value: 'right', label: 'Align right', path: 'M4 6h16M10 10h10M4 14h16M10 18h10' },
  ];
  readonly fontSizes: { value: FontSize; label: string; short: string }[] = [
    { value: 'sm', label: 'Small', short: 'S' },
    { value: 'md', label: 'Medium', short: 'M' },
    { value: 'lg', label: 'Large', short: 'L' },
    { value: 'xl', label: 'Extra large', short: 'XL' },
  ];
}
