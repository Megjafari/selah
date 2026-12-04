// The 66 books in Protestant order, with the same ids and chapter counts
// as the backend's BibleStructure. Kept here so the book list does not
// depend on API.Bible answering.

export type Testament = 'OT' | 'NT';

export type Section =
  | 'law'
  | 'history'
  | 'wisdom'
  | 'major'
  | 'minor'
  | 'gospels'
  | 'acts'
  | 'paul'
  | 'general'
  | 'prophecy';

export interface CanonBook {
  id: string;
  name: string;
  testament: Testament;
  section: Section;
  chapters: number;
}

export const SECTIONS: { id: Section; name: string; testament: Testament }[] = [
  { id: 'law', name: 'Law', testament: 'OT' },
  { id: 'history', name: 'History', testament: 'OT' },
  { id: 'wisdom', name: 'Poetry & Wisdom', testament: 'OT' },
  { id: 'major', name: 'Major Prophets', testament: 'OT' },
  { id: 'minor', name: 'Minor Prophets', testament: 'OT' },
  { id: 'gospels', name: 'Gospels', testament: 'NT' },
  { id: 'acts', name: 'History', testament: 'NT' },
  { id: 'paul', name: "Paul's Letters", testament: 'NT' },
  { id: 'general', name: 'General Letters', testament: 'NT' },
  { id: 'prophecy', name: 'Prophecy', testament: 'NT' },
];

export const BOOKS: CanonBook[] = [
  { id: 'GEN', name: 'Genesis', testament: 'OT', section: 'law', chapters: 50 },
  { id: 'EXO', name: 'Exodus', testament: 'OT', section: 'law', chapters: 40 },
  { id: 'LEV', name: 'Leviticus', testament: 'OT', section: 'law', chapters: 27 },
  { id: 'NUM', name: 'Numbers', testament: 'OT', section: 'law', chapters: 36 },
  { id: 'DEU', name: 'Deuteronomy', testament: 'OT', section: 'law', chapters: 34 },
  { id: 'JOS', name: 'Joshua', testament: 'OT', section: 'history', chapters: 24 },
  { id: 'JDG', name: 'Judges', testament: 'OT', section: 'history', chapters: 21 },
  { id: 'RUT', name: 'Ruth', testament: 'OT', section: 'history', chapters: 4 },
  { id: '1SA', name: '1 Samuel', testament: 'OT', section: 'history', chapters: 31 },
  { id: '2SA', name: '2 Samuel', testament: 'OT', section: 'history', chapters: 24 },
  { id: '1KI', name: '1 Kings', testament: 'OT', section: 'history', chapters: 22 },
  { id: '2KI', name: '2 Kings', testament: 'OT', section: 'history', chapters: 25 },
  { id: '1CH', name: '1 Chronicles', testament: 'OT', section: 'history', chapters: 29 },
  { id: '2CH', name: '2 Chronicles', testament: 'OT', section: 'history', chapters: 36 },
  { id: 'EZR', name: 'Ezra', testament: 'OT', section: 'history', chapters: 10 },
  { id: 'NEH', name: 'Nehemiah', testament: 'OT', section: 'history', chapters: 13 },
  { id: 'EST', name: 'Esther', testament: 'OT', section: 'history', chapters: 10 },
  { id: 'JOB', name: 'Job', testament: 'OT', section: 'wisdom', chapters: 42 },
  { id: 'PSA', name: 'Psalms', testament: 'OT', section: 'wisdom', chapters: 150 },
  { id: 'PRO', name: 'Proverbs', testament: 'OT', section: 'wisdom', chapters: 31 },
  { id: 'ECC', name: 'Ecclesiastes', testament: 'OT', section: 'wisdom', chapters: 12 },
  { id: 'SNG', name: 'Song of Songs', testament: 'OT', section: 'wisdom', chapters: 8 },
  { id: 'ISA', name: 'Isaiah', testament: 'OT', section: 'major', chapters: 66 },
  { id: 'JER', name: 'Jeremiah', testament: 'OT', section: 'major', chapters: 52 },
  { id: 'LAM', name: 'Lamentations', testament: 'OT', section: 'major', chapters: 5 },
  { id: 'EZK', name: 'Ezekiel', testament: 'OT', section: 'major', chapters: 48 },
  { id: 'DAN', name: 'Daniel', testament: 'OT', section: 'major', chapters: 12 },
  { id: 'HOS', name: 'Hosea', testament: 'OT', section: 'minor', chapters: 14 },
  { id: 'JOL', name: 'Joel', testament: 'OT', section: 'minor', chapters: 3 },
  { id: 'AMO', name: 'Amos', testament: 'OT', section: 'minor', chapters: 9 },
  { id: 'OBA', name: 'Obadiah', testament: 'OT', section: 'minor', chapters: 1 },
  { id: 'JON', name: 'Jonah', testament: 'OT', section: 'minor', chapters: 4 },
  { id: 'MIC', name: 'Micah', testament: 'OT', section: 'minor', chapters: 7 },
  { id: 'NAM', name: 'Nahum', testament: 'OT', section: 'minor', chapters: 3 },
  { id: 'HAB', name: 'Habakkuk', testament: 'OT', section: 'minor', chapters: 3 },
  { id: 'ZEP', name: 'Zephaniah', testament: 'OT', section: 'minor', chapters: 3 },
  { id: 'HAG', name: 'Haggai', testament: 'OT', section: 'minor', chapters: 2 },
  { id: 'ZEC', name: 'Zechariah', testament: 'OT', section: 'minor', chapters: 14 },
  { id: 'MAL', name: 'Malachi', testament: 'OT', section: 'minor', chapters: 4 },
  { id: 'MAT', name: 'Matthew', testament: 'NT', section: 'gospels', chapters: 28 },
  { id: 'MRK', name: 'Mark', testament: 'NT', section: 'gospels', chapters: 16 },
  { id: 'LUK', name: 'Luke', testament: 'NT', section: 'gospels', chapters: 24 },
  { id: 'JHN', name: 'John', testament: 'NT', section: 'gospels', chapters: 21 },
  { id: 'ACT', name: 'Acts', testament: 'NT', section: 'acts', chapters: 28 },
  { id: 'ROM', name: 'Romans', testament: 'NT', section: 'paul', chapters: 16 },
  { id: '1CO', name: '1 Corinthians', testament: 'NT', section: 'paul', chapters: 16 },
  { id: '2CO', name: '2 Corinthians', testament: 'NT', section: 'paul', chapters: 13 },
  { id: 'GAL', name: 'Galatians', testament: 'NT', section: 'paul', chapters: 6 },
  { id: 'EPH', name: 'Ephesians', testament: 'NT', section: 'paul', chapters: 6 },
  { id: 'PHP', name: 'Philippians', testament: 'NT', section: 'paul', chapters: 4 },
  { id: 'COL', name: 'Colossians', testament: 'NT', section: 'paul', chapters: 4 },
  { id: '1TH', name: '1 Thessalonians', testament: 'NT', section: 'paul', chapters: 5 },
  { id: '2TH', name: '2 Thessalonians', testament: 'NT', section: 'paul', chapters: 3 },
  { id: '1TI', name: '1 Timothy', testament: 'NT', section: 'paul', chapters: 6 },
  { id: '2TI', name: '2 Timothy', testament: 'NT', section: 'paul', chapters: 4 },
  { id: 'TIT', name: 'Titus', testament: 'NT', section: 'paul', chapters: 3 },
  { id: 'PHM', name: 'Philemon', testament: 'NT', section: 'paul', chapters: 1 },
  { id: 'HEB', name: 'Hebrews', testament: 'NT', section: 'general', chapters: 13 },
  { id: 'JAS', name: 'James', testament: 'NT', section: 'general', chapters: 5 },
  { id: '1PE', name: '1 Peter', testament: 'NT', section: 'general', chapters: 5 },
  { id: '2PE', name: '2 Peter', testament: 'NT', section: 'general', chapters: 3 },
  { id: '1JN', name: '1 John', testament: 'NT', section: 'general', chapters: 5 },
  { id: '2JN', name: '2 John', testament: 'NT', section: 'general', chapters: 1 },
  { id: '3JN', name: '3 John', testament: 'NT', section: 'general', chapters: 1 },
  { id: 'JUD', name: 'Jude', testament: 'NT', section: 'general', chapters: 1 },
  { id: 'REV', name: 'Revelation', testament: 'NT', section: 'prophecy', chapters: 22 },
];

export const BOOK_NAMES: Record<string, string> = Object.fromEntries(
  BOOKS.map((b) => [b.id, b.name]),
);
