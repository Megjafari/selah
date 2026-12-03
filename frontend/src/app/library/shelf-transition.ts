import { Injectable, inject } from '@angular/core';
import { ViewTransitionsFeatureOptions } from '@angular/router';

// Route changes swap pages at once, except when a book is opened from the
// bookshelf: then its cover flies into place on the book page.
@Injectable({ providedIn: 'root' })
export class ShelfTransition {
  private opening = false;

  // The next navigation is a book being opened from the shelf.
  expect() {
    this.opening = true;
  }

  take(): boolean {
    const opening = this.opening;
    this.opening = false;
    return opening;
  }
}

export const shelfViewTransitions: ViewTransitionsFeatureOptions = {
  skipInitialTransition: true,
  // Runs in an injection context.
  onViewTransitionCreated: ({ transition }) => {
    if (!inject(ShelfTransition).take()) transition.skipTransition();
  },
};
