import { BOOKS, CanonBook } from '../bible/canon';

export interface Passage {
  book: CanonBook;
  chapter: number | null;
  verse: number | null;
  label: string;
}

// Short forms that are not the start of the book's name.
const ALIASES: Record<string, string> = {
  jn: 'JHN',
  mt: 'MAT',
  mk: 'MRK',
  lk: 'LUK',
  jas: 'JAS',
  jud: 'JUD',
  rev: 'REV',
  revelations: 'REV',
  song: 'SNG',
  songofsolomon: 'SNG',
  canticles: 'SNG',
};

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// Reads "john 3", "1 cor 13:4", "psalm 23" or "genesis" as places to open in
// the reader. A name that fits several books ("j") gives up to three.
export function findPassages(query: string, max = 3): Passage[] {
  const match = query
    .trim()
    .match(/^([1-3]?\s*[a-zA-Z][a-zA-Z .]*?)\s*(\d+)?(?:\s*[:.]\s*(\d+))?\s*$/);
  if (!match) return [];
  const name = normalize(match[1]);
  if (name.replace(/\d/g, '').length < 2) return [];

  const alias = ALIASES[name];
  const books = alias
    ? BOOKS.filter((b) => b.id === alias)
    : BOOKS.filter((b) => normalize(b.name).startsWith(name) || normalize(b.id) === name);

  return books.slice(0, max).map((book) => {
    const chapter = match[2] ? Math.min(Math.max(Number(match[2]), 1), book.chapters) : null;
    const verse = chapter && match[3] ? Math.max(Number(match[3]), 1) : null;
    const label = chapter ? `${book.name} ${chapter}${verse ? `:${verse}` : ''}` : book.name;
    return { book, chapter, verse, label };
  });
}
