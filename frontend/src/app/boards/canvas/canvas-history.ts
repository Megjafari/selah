import { CanvasElement } from './canvas-elements';

export type Snapshot = ReadonlyMap<string, CanvasElement>;

const LIMIT = 100;

// Undo and redo for the canvas elements. Each entry is the whole set of
// elements before a change; elements are immutable, so a snapshot only
// copies the map, not the elements.
export class CanvasHistory {
  private past: Snapshot[] = [];
  private future: Snapshot[] = [];

  // Call after a change, with the elements as they were before it.
  record(before: Snapshot) {
    this.past.push(before);
    if (this.past.length > LIMIT) this.past.shift();
    this.future = [];
  }

  undo(current: Snapshot): Snapshot | null {
    const previous = this.past.pop();
    if (!previous) return null;
    this.future.push(current);
    return previous;
  }

  redo(current: Snapshot): Snapshot | null {
    const next = this.future.pop();
    if (!next) return null;
    this.past.push(current);
    return next;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  clear() {
    this.past = [];
    this.future = [];
  }
}
