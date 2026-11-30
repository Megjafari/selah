import { Component, input } from '@angular/core';

// Selah's mark: a pause sign whose left bar is a sword.
// The pause is the Hebrew "selah" of the Psalms, a rest in God's presence;
// the sword is the Persian "selāh" (سلاح), a weapon, and the word of God,
// "the sword of the Spirit" (Ephesians 6:17).
// Keep in step with public/logo.svg and public/favicon.svg.
@Component({
  selector: 'app-logo',
  host: { class: 'inline-flex items-center' },
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      viewBox="0 0 64 64"
      fill="currentColor"
      [attr.role]="label() ? 'img' : null"
      [attr.aria-label]="label() || null"
      [attr.aria-hidden]="label() ? null : 'true'"
    >
      <!-- Sword: pommel, grip, crossguard, blade -->
      <circle cx="24" cy="9" r="3.2" />
      <rect x="22.4" y="11" width="3.2" height="8.5" rx="1" />
      <rect x="14.5" y="19" width="19" height="3.6" rx="1.8" />
      <path d="M20.6 24.6h6.8v24.2L24 55.4l-3.4-6.6z" />
      <!-- The pause's other bar -->
      <rect x="36.6" y="24.6" width="6.8" height="30.8" rx="3.4" />
    </svg>
  `,
})
export class Logo {
  size = input(28);
  // Accessible name; empty when the logo sits next to the word "selah".
  label = input('');
}
