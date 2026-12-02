import { Component, input } from '@angular/core';

// The thin chevron of the row arrows, for links: "‹ Books", "View all ›".
@Component({
  selector: 'app-chevron',
  host: { class: 'chevron', 'aria-hidden': 'true' },
  template: `
    <svg
      viewBox="0 0 24 24"
      [attr.width]="size()"
      [attr.height]="size()"
      fill="none"
      stroke="currentColor"
      stroke-width="2.25"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path [attr.d]="dir() === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'" />
    </svg>
  `,
})
export class Chevron {
  dir = input<'left' | 'right'>('right');
  size = input(14);
}
