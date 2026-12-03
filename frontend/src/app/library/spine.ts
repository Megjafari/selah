import { Injectable, inject, signal } from '@angular/core';
import { LibraryApi, LibraryBook } from './library-api';

// Book spines for the bookshelf. The book APIs only have front covers, so a
// spine is drawn: coloured like its cover, as thick as the book is long.

// Muted bookbinding colours for books whose cover colour is not known (yet).
const BINDINGS = [
  '#6b2e2a',
  '#2f4a3a',
  '#2b3d5c',
  '#8a6a2f',
  '#54456b',
  '#3d3a36',
  '#7a4b32',
  '#b9a57f',
];

const STORAGE_KEY = 'selah.spineColors.v1';
const PARALLEL = 4;

export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function bindingColor(title: string): string {
  return BINDINGS[hash(title) % BINDINGS.length];
}

// Width in pixels: from the page count when known, otherwise a likely one.
export function spineWidth(book: Pick<LibraryBook, 'id' | 'pageCount'>): number {
  const pages =
    book.pageCount && book.pageCount > 0 ? book.pageCount : 180 + (hash(`w${book.id}`) % 220);
  return Math.round(Math.min(78, Math.max(28, 16 + Math.sqrt(pages) * 1.7)));
}

// Height as a share of the shelf, so the books are not all the same size.
export function spineHeight(book: Pick<LibraryBook, 'id'>): number {
  return 90 + (hash(`h${book.id}`) % 11);
}

// What fits on a spine: the title without its subtitle, and the first
// author's surname.
export function spineTitle(title: string): string {
  const short = title.split(/\s*[:(]/)[0].trim();
  return short.length > 0 ? short : title;
}

export function spineAuthor(authors: string | null): string | null {
  const first = authors?.split(',')[0].trim();
  if (!first) return null;
  return first.split(/\s+/).pop() ?? first;
}

// Dark or light text, whichever reads better on the colour.
export function inkOn(hex: string): string {
  return luminance(hex) > 0.42 ? '#221c17' : '#f6efe2';
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

// The cover's main colour: pixels grouped into coarse buckets, colourful
// ones counting more, and the biggest bucket's average returned.
export function dominantColor(rgba: ArrayLike<number>): string | null {
  const buckets = new Map<number, { weight: number; r: number; g: number; b: number }>();
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue;
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const saturation = max === 0 ? 0 : (max - min) / max;
    const weight = 1 + saturation * 2;
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const bucket = buckets.get(key) ?? { weight: 0, r: 0, g: 0, b: 0 };
    bucket.weight += weight;
    bucket.r += r * weight;
    bucket.g += g * weight;
    bucket.b += b * weight;
    buckets.set(key, bucket);
  }
  let best: { weight: number; r: number; g: number; b: number } | null = null;
  for (const bucket of buckets.values()) if (!best || bucket.weight > best.weight) best = bucket;
  if (!best) return null;
  const hex = (n: number) =>
    Math.round(n / best!.weight)
      .toString(16)
      .padStart(2, '0');
  return `#${hex(best.r)}${hex(best.g)}${hex(best.b)}`;
}

function coverKey(book: LibraryBook): string | null {
  return book.coverUrl ?? (book.coverId ? `ol:${book.coverId}` : null);
}

// Each cover's colour is worked out once and remembered in this browser.
@Injectable({ providedIn: 'root' })
export class SpineColors {
  private api = inject(LibraryApi);
  private colors = signal<Record<string, string>>(readStored());
  private queue: LibraryBook[] = [];
  private asked = new Set<string>();
  private running = 0;

  color(book: LibraryBook): string {
    const key = coverKey(book);
    const known = key ? this.colors()[key] : undefined;
    if (known) return known;
    if (key && !this.asked.has(key)) {
      this.asked.add(key);
      this.queue.push(book);
      queueMicrotask(() => this.next());
    }
    return bindingColor(book.title);
  }

  private next() {
    while (this.running < PARALLEL && this.queue.length > 0) {
      const book = this.queue.shift()!;
      this.running++;
      this.api.coverThumbnail(book.id).subscribe({
        next: (blob) =>
          readColor(blob)
            .then((color) => color && this.remember(coverKey(book)!, color))
            .finally(() => this.done()),
        error: () => this.done(),
      });
    }
  }

  private done() {
    this.running--;
    this.next();
  }

  private remember(key: string, color: string) {
    this.colors.update((all) => ({ ...all, [key]: color }));
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.colors()));
    } catch {
      // Remembering is a speed-up only.
    }
  }
}

async function readColor(blob: Blob): Promise<string | null> {
  if (typeof createImageBitmap === 'undefined' || typeof document === 'undefined') return null;
  try {
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = 24;
    canvas.height = 36;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return dominantColor(context.getImageData(0, 0, canvas.width, canvas.height).data);
  } catch {
    return null;
  }
}

function readStored(): Record<string, string> {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    return stored && typeof stored === 'object' ? stored : {};
  } catch {
    return {};
  }
}
