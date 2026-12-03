import { Component, input } from '@angular/core';

export type PlantKind = 'pot' | 'trailing';

interface Leaf {
  x: number;
  y: number;
  // Turn in degrees (0 points up) and size.
  r: number;
  s: number;
  tone: 'dark' | 'mid' | 'light';
}

let nextId = 0;

// A snake plant's leaves, rising from the soil at y = 80.
const SNAKE_LEAVES = [
  'M27 82 C 20 62, 9 38, 4 12 C 13 34, 24 58, 32 82 Z',
  'M34 82 C 40 60, 50 40, 57 22 C 52 44, 42 64, 38 82 Z',
  'M29 82 C 25 56, 24 28, 30 2 C 35 28, 36 56, 34 82 Z',
  'M25 82 C 19 70, 12 60, 8 50 C 17 58, 25 68, 30 82 Z',
  'M36 82 C 40 70, 46 62, 52 56 C 48 66, 42 74, 40 82 Z',
  'M31 82 C 33 66, 38 46, 44 32 C 42 50, 38 66, 36 82 Z',
];

// A pothos leaf: heart-shaped, the stalk at 0,0 and the tip up.
const HEART =
  'M0 0 C -3 1, -7 -1, -6 -5 C -5 -9, -2 -12, 0 -15 C 2 -12, 5 -9, 6 -5 C 7 -1, 3 1, 0 0 Z';

// Leaves over the pot's rim (the pot stands on the plank at y = 62).
const CROWN: Leaf[] = [
  // Back layer, standing up behind the others
  { x: 34, y: 30, r: -50, s: 1.15, tone: 'dark' },
  { x: 66, y: 30, r: 55, s: 1.15, tone: 'dark' },
  { x: 42, y: 26, r: -20, s: 1.2, tone: 'mid' },
  { x: 58, y: 26, r: 25, s: 1.2, tone: 'dark' },
  { x: 50, y: 24, r: -3, s: 1.15, tone: 'mid' },
  { x: 26, y: 36, r: -85, s: 1.05, tone: 'mid' },
  { x: 74, y: 36, r: 88, s: 1.05, tone: 'mid' },
  { x: 20, y: 42, r: -120, s: 0.9, tone: 'dark' },
  { x: 80, y: 42, r: 125, s: 0.9, tone: 'dark' },
  // Front
  { x: 30, y: 34, r: -70, s: 1.1, tone: 'dark' },
  { x: 70, y: 34, r: 70, s: 1.1, tone: 'dark' },
  { x: 38, y: 30, r: -35, s: 1.25, tone: 'mid' },
  { x: 62, y: 30, r: 40, s: 1.2, tone: 'mid' },
  { x: 50, y: 30, r: 5, s: 1.35, tone: 'light' },
  { x: 44, y: 31, r: -12, s: 1.05, tone: 'light' },
  { x: 57, y: 31, r: 18, s: 1, tone: 'dark' },
  { x: 24, y: 40, r: -110, s: 0.95, tone: 'mid' },
  { x: 76, y: 40, r: 115, s: 0.95, tone: 'light' },
  { x: 36, y: 33, r: -60, s: 0.95, tone: 'light' },
  { x: 64, y: 33, r: 62, s: 0.95, tone: 'mid' },
  { x: 47, y: 34, r: -28, s: 0.9, tone: 'dark' },
  { x: 54, y: 34, r: 30, s: 0.9, tone: 'light' },
  { x: 30, y: 40, r: -100, s: 0.85, tone: 'light' },
  { x: 70, y: 40, r: 102, s: 0.85, tone: 'dark' },
];

// Leaves along the vines that hang over the plank.
const HANGING: Leaf[] = [
  { x: 22, y: 58, r: -140, s: 0.9, tone: 'mid' },
  { x: 16, y: 78, r: 150, s: 0.85, tone: 'light' },
  { x: 20, y: 98, r: -160, s: 0.8, tone: 'dark' },
  { x: 14, y: 116, r: 165, s: 0.75, tone: 'mid' },
  { x: 17, y: 134, r: -170, s: 0.7, tone: 'light' },
  { x: 78, y: 60, r: 140, s: 0.9, tone: 'light' },
  { x: 84, y: 82, r: -150, s: 0.85, tone: 'mid' },
  { x: 79, y: 102, r: 160, s: 0.75, tone: 'dark' },
  { x: 36, y: 76, r: -165, s: 0.75, tone: 'dark' },
  { x: 40, y: 94, r: 170, s: 0.7, tone: 'light' },
  // More along the vines
  { x: 26, y: 50, r: -120, s: 0.95, tone: 'dark' },
  { x: 19, y: 68, r: -145, s: 0.85, tone: 'mid' },
  { x: 21, y: 88, r: 155, s: 0.8, tone: 'light' },
  { x: 15, y: 106, r: -155, s: 0.75, tone: 'dark' },
  { x: 16, y: 124, r: 160, s: 0.7, tone: 'mid' },
  { x: 74, y: 52, r: 120, s: 0.95, tone: 'dark' },
  { x: 82, y: 70, r: 145, s: 0.85, tone: 'mid' },
  { x: 85, y: 92, r: -155, s: 0.8, tone: 'light' },
  { x: 80, y: 110, r: 165, s: 0.7, tone: 'mid' },
  { x: 38, y: 64, r: -150, s: 0.8, tone: 'light' },
  { x: 39, y: 86, r: 160, s: 0.7, tone: 'mid' },
  // The fourth vine
  { x: 60, y: 66, r: 150, s: 0.8, tone: 'mid' },
  { x: 63, y: 82, r: -160, s: 0.75, tone: 'light' },
  { x: 61, y: 98, r: 165, s: 0.7, tone: 'dark' },
  { x: 64, y: 112, r: -170, s: 0.65, tone: 'mid' },
];

// A house plant on a shelf of the overview's bookcase, only for looks.
// Drawn in greens and a terracotta pot, shaded so they look round, and mixed
// with the page colour so they sit in both themes; sized in em, so they grow
// with the shelf.
// pot: a snake plant standing on the plank, nearly as tall as the books.
// trailing: a pothos whose vines hang down over the front of the plank.
@Component({
  selector: 'app-shelf-plant',
  host: { 'aria-hidden': 'true', '[attr.data-kind]': 'kind()' },
  template: `
    <svg [attr.viewBox]="kind() === 'pot' ? '0 0 60 120' : '0 0 100 150'" class="plant-svg">
      <defs>
        <!-- A round pot: shade at both sides, light from the left -->
        <linearGradient [attr.id]="id + '-clay'" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" class="clay-shade" />
          <stop offset="0.3" class="clay-lit" />
          <stop offset="0.65" class="clay" />
          <stop offset="1" class="clay-shade" />
        </linearGradient>
        <linearGradient [attr.id]="id + '-rim'" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" class="clay-shade" />
          <stop offset="0.3" class="clay-lit" />
          <stop offset="1" class="clay-shade" />
        </linearGradient>
        <!-- Leaves darker at the base -->
        <linearGradient [attr.id]="id + '-snake'" x1="0" x2="0" y1="1" y2="0">
          <stop offset="0" class="leaf-dark" />
          <stop offset="1" class="leaf-mid" />
        </linearGradient>
        <!-- The pale wavy bands across a snake plant's leaves -->
        <pattern [attr.id]="id + '-bands'" patternUnits="userSpaceOnUse" width="12" height="6">
          <path d="M0 3 Q 3 0.5, 6 3 T 12 3" class="band" />
        </pattern>
        @for (tone of tones; track tone) {
          <linearGradient [attr.id]="id + '-' + tone" x1="0" x2="1" y1="1" y2="0">
            <stop offset="0" [attr.class]="'leaf-' + tone" />
            <stop offset="1" [attr.class]="'leaf-' + tone + '-lit'" />
          </linearGradient>
        }
      </defs>

      @if (kind() === 'pot') {
        @for (d of snakeLeaves; track $index) {
          <path [attr.d]="d" [attr.fill]="url('snake')" class="snake-leaf" />
          <path [attr.d]="d" [attr.fill]="url('bands')" opacity="0.5" />
        }
        <!-- Pot, soil and rim -->
        <path d="M13 86 H47 L43.5 120 H16.5 Z" [attr.fill]="url('clay')" />
        <path d="M13 86 H47 L46.6 89.5 H13.4 Z" class="pot-shadow" />
        <rect x="10" y="78" width="40" height="9" rx="1.6" [attr.fill]="url('rim')" />
        <ellipse cx="30" cy="79.5" rx="18" ry="2.2" class="soil" />
        <rect x="10" y="78" width="40" height="1.2" rx="0.6" class="rim-light" />
      } @else {
        <!-- Vines over the front of the plank -->
        <path class="vine" d="M30 52 C 20 62, 14 76, 18 92 C 21 106, 13 120, 16 140" />
        <path class="vine" d="M70 52 C 82 64, 86 78, 81 94 C 78 102, 80 108, 81 112" />
        <path class="vine" d="M42 58 C 36 70, 40 82, 38 98" />
        <path class="vine" d="M58 58 C 64 70, 60 84, 63 98 C 65 106, 62 110, 64 114" />
        @for (leaf of hanging; track $index) {
          <g [attr.transform]="place(leaf)">
            <path [attr.d]="heart" [attr.fill]="url(leaf.tone)" />
            <path d="M0 -1 L0 -13" class="vein" />
          </g>
        }
        <!-- Pot, soil and rim; it stands on the plank at y = 62 -->
        <path d="M27 38 H73 L69 62 H31 Z" [attr.fill]="url('clay')" />
        <path d="M27 38 H73 L72.6 41 H27.4 Z" class="pot-shadow" />
        <rect x="24" y="31" width="52" height="8" rx="1.6" [attr.fill]="url('rim')" />
        <ellipse cx="50" cy="32.5" rx="24" ry="2.4" class="soil" />
        <rect x="24" y="31" width="52" height="1.2" rx="0.6" class="rim-light" />
        @for (leaf of crown; track $index) {
          <g [attr.transform]="place(leaf)">
            <path [attr.d]="heart" [attr.fill]="url(leaf.tone)" />
            <path d="M0 -1 L0 -13" class="vein" />
          </g>
        }
      }
    </svg>
  `,
  styles: `
    :host {
      --leaf-dark: color-mix(in srgb, #1f4d33 90%, var(--color-bg));
      --leaf-mid: color-mix(in srgb, #357a47 90%, var(--color-bg));
      --leaf-light: color-mix(in srgb, #5c9e5a 90%, var(--color-bg));
      --clay: color-mix(in srgb, #b4673f 88%, var(--color-bg));

      display: block;
      pointer-events: none;
    }

    :host([data-kind='pot']) {
      width: 4.6em;
      height: 9.2em;
    }

    /* Only the pot and the leaves over it count for the shelf; the vines
       hang below it. */
    :host([data-kind='trailing']) {
      position: relative;
      width: 6.6em;
      height: 4.1em;
    }

    .plant-svg {
      display: block;
      width: 100%;
      height: 100%;
      overflow: visible;
      filter: drop-shadow(0.15em 0.12em 0.12em rgb(0 0 0 / 0.28));
    }

    :host([data-kind='trailing']) .plant-svg {
      position: absolute;
      top: 0;
      left: 0;
      height: 9.9em;
    }

    .leaf-dark {
      stop-color: var(--leaf-dark);
    }
    .leaf-dark-lit {
      stop-color: color-mix(in srgb, var(--leaf-dark) 80%, #fff);
    }
    .leaf-mid {
      stop-color: var(--leaf-mid);
    }
    .leaf-mid-lit {
      stop-color: color-mix(in srgb, var(--leaf-mid) 78%, #fff);
    }
    .leaf-light {
      stop-color: var(--leaf-light);
    }
    .leaf-light-lit {
      stop-color: color-mix(in srgb, var(--leaf-light) 72%, #f3eb9c);
    }

    /* A snake plant's leaves have yellow edges. */
    .snake-leaf {
      stroke: color-mix(in srgb, #c7bf58 85%, var(--color-bg));
      stroke-width: 0.9;
      stroke-linejoin: round;
    }

    .band {
      fill: none;
      stroke: color-mix(in srgb, #a9cf98 80%, var(--color-bg));
      stroke-width: 0.9;
    }

    .vein {
      fill: none;
      stroke: rgb(255 255 255 / 0.28);
      stroke-width: 0.5;
      stroke-linecap: round;
    }

    .vine {
      fill: none;
      stroke: var(--leaf-dark);
      stroke-width: 1.1;
      stroke-linecap: round;
    }

    .clay {
      stop-color: var(--clay);
    }
    .clay-lit {
      stop-color: color-mix(in srgb, var(--clay) 82%, #ffd9b8);
    }
    .clay-shade {
      stop-color: color-mix(in srgb, var(--clay) 62%, #2a1206);
    }

    /* Under the rim */
    .pot-shadow {
      fill: rgb(0 0 0 / 0.22);
    }

    .rim-light {
      fill: rgb(255 255 255 / 0.22);
    }

    .soil {
      fill: color-mix(in srgb, #3b2a1e 92%, var(--color-bg));
    }
  `,
})
export class ShelfPlant {
  kind = input.required<PlantKind>();

  // Gradient ids must be unique on the page.
  readonly id = `plant-${nextId++}`;
  readonly tones = ['dark', 'mid', 'light'] as const;
  readonly snakeLeaves = SNAKE_LEAVES;
  readonly heart = HEART;
  readonly crown = CROWN;
  readonly hanging = HANGING;

  url(name: string) {
    return `url(#${this.id}-${name})`;
  }

  place(leaf: Leaf) {
    return `translate(${leaf.x} ${leaf.y}) rotate(${leaf.r}) scale(${leaf.s})`;
  }
}
