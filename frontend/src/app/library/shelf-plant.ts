import { Component, input } from '@angular/core';

export type PlantKind = 'pot' | 'trailing';

// A house plant on a shelf of the overview's bookcase, only for looks.
// Drawn in the app's own greens and a terracotta pot, mixed with the page
// colour so it sits in both themes; sized in em, so it grows with the shelf.
// pot: a snake plant standing on the plank.
// trailing: a pothos whose vines hang down over the front of the plank.
@Component({
  selector: 'app-shelf-plant',
  host: { 'aria-hidden': 'true', '[attr.data-kind]': 'kind()' },
  template: `
    @if (kind() === 'pot') {
      <svg viewBox="0 0 60 92" class="plant-svg">
        <path class="leaf dark" d="M28 60 C 18 47, 10 31, 7 15 C 17 28, 25 43, 31 60 Z" />
        <path class="leaf mid" d="M32 60 C 42 47, 50 33, 54 20 C 45 31, 36 45, 29 60 Z" />
        <path class="leaf light" d="M30 60 C 23 41, 22 21, 27 2 C 32 21, 35 41, 31 60 Z" />
        <path class="leaf dark" d="M30 60 C 26 50, 20 42, 15 36 C 23 41, 29 50, 32 60 Z" />
        <path class="leaf mid" d="M31 60 C 36 50, 40 44, 45 40 C 41 47, 35 53, 33 60 Z" />
        <path class="pot" d="M15 60 H45 L41.5 92 H18.5 Z" />
        <rect class="rim" x="12" y="56" width="36" height="7" rx="1.5" />
      </svg>
    } @else {
      <svg viewBox="0 0 80 100" class="plant-svg">
        <!-- Vines over the front of the plank -->
        <path class="vine" d="M25 37 C 15 46, 11 60, 15 74 C 18 84, 13 92, 11 98" />
        <path class="vine" d="M55 37 C 66 48, 70 62, 64 76 C 61 84, 64 90, 67 95" />
        <path class="vine" d="M33 39 C 29 52, 32 62, 29 70" />
        <g class="leaf mid">
          <ellipse cx="14" cy="52" rx="4.2" ry="2.8" transform="rotate(-35 14 52)" />
          <ellipse cx="16" cy="72" rx="4" ry="2.6" transform="rotate(30 16 72)" />
          <ellipse cx="12" cy="90" rx="3.8" ry="2.5" transform="rotate(-40 12 90)" />
          <ellipse cx="66" cy="56" rx="4.2" ry="2.8" transform="rotate(35 66 56)" />
          <ellipse cx="63" cy="80" rx="4" ry="2.6" transform="rotate(-30 63 80)" />
          <ellipse cx="29" cy="68" rx="3.6" ry="2.4" transform="rotate(25 29 68)" />
        </g>
        <g class="leaf light">
          <ellipse cx="18" cy="62" rx="3.6" ry="2.4" transform="rotate(40 18 62)" />
          <ellipse cx="66" cy="92" rx="3.6" ry="2.4" transform="rotate(-35 66 92)" />
          <ellipse cx="68" cy="68" rx="3.6" ry="2.4" transform="rotate(-50 68 68)" />
        </g>
        <!-- The pot, standing on the plank at y = 40 -->
        <path class="pot" d="M24 22 H56 L52.5 40 H27.5 Z" />
        <rect class="rim" x="22" y="18" width="36" height="6" rx="1.5" />
        <!-- Leaves over the rim -->
        <g class="leaf dark">
          <ellipse cx="30" cy="15" rx="6" ry="4" transform="rotate(-30 30 15)" />
          <ellipse cx="52" cy="15" rx="6" ry="4" transform="rotate(30 52 15)" />
        </g>
        <g class="leaf light">
          <ellipse cx="40" cy="10" rx="6.5" ry="4.2" transform="rotate(-8 40 10)" />
          <ellipse cx="25" cy="21" rx="5" ry="3.2" transform="rotate(-50 25 21)" />
          <ellipse cx="56" cy="22" rx="5" ry="3.2" transform="rotate(50 56 22)" />
        </g>
        <g class="leaf mid">
          <ellipse cx="46" cy="13" rx="5" ry="3.4" transform="rotate(20 46 13)" />
          <ellipse cx="34" cy="9" rx="4.6" ry="3" transform="rotate(-25 34 9)" />
        </g>
      </svg>
    }
  `,
  styles: `
    :host {
      --leaf-dark: color-mix(in srgb, #24563a 88%, var(--color-bg));
      --leaf-mid: color-mix(in srgb, #3a7a4c 88%, var(--color-bg));
      --leaf-light: color-mix(in srgb, #5d9a68 88%, var(--color-bg));
      --clay: color-mix(in srgb, #b4673f 86%, var(--color-bg));
      --clay-dark: color-mix(in srgb, #8e4c2c 86%, var(--color-bg));

      display: block;
      pointer-events: none;
    }

    :host([data-kind='pot']) {
      width: 3.4em;
      height: 5.2em;
    }

    /* Only the pot counts for the shelf; the vines hang below it. */
    :host([data-kind='trailing']) {
      position: relative;
      width: 4.4em;
      height: 2.2em;
    }

    .plant-svg {
      display: block;
      width: 100%;
      height: 100%;
      overflow: visible;
      filter: drop-shadow(0 2px 2px rgb(0 0 0 / 0.2));
    }

    :host([data-kind='trailing']) .plant-svg {
      position: absolute;
      top: 0;
      left: 0;
      height: 5.5em;
    }

    .leaf.dark {
      fill: var(--leaf-dark);
    }

    .leaf.mid {
      fill: var(--leaf-mid);
    }

    .leaf.light {
      fill: var(--leaf-light);
    }

    .vine {
      fill: none;
      stroke: var(--leaf-dark);
      stroke-width: 1.2;
      stroke-linecap: round;
    }

    .pot {
      fill: var(--clay);
    }

    .rim {
      fill: var(--clay-dark);
    }
  `,
})
export class ShelfPlant {
  kind = input.required<PlantKind>();
}
