import { findPassages } from './passage';

const labels = (q: string) => findPassages(q).map((p) => p.label);

describe('findPassages', () => {
  it('reads a book and chapter', () => {
    const [p] = findPassages('john 3');
    expect(p.book.id).toBe('JHN');
    expect(p.chapter).toBe(3);
    expect(p.verse).toBeNull();
    expect(p.label).toBe('John 3');
  });

  it('reads numbered books, short names and verses', () => {
    expect(labels('1 cor 13:4')).toEqual(['1 Corinthians 13:4']);
    expect(labels('1cor 13.4')).toEqual(['1 Corinthians 13:4']);
    expect(labels('rom 8')).toEqual(['Romans 8']);
  });

  it('knows common short forms', () => {
    expect(labels('jn 1')).toEqual(['John 1']);
    expect(labels('rev 21')).toEqual(['Revelation 21']);
    expect(labels('song 2')[0]).toMatch(/^Song of /);
  });

  it('opens a whole book without a chapter', () => {
    const [p] = findPassages('genesis');
    expect(p.chapter).toBeNull();
    expect(p.label).toBe('Genesis');
  });

  it('keeps the chapter inside the book', () => {
    expect(labels('jude 5')).toEqual(['Jude 1']);
    expect(labels('psalm 0')[0]).toMatch(/ 1$/);
  });

  it('offers a few books when the name fits several', () => {
    const found = findPassages('jo');
    expect(found.length).toBe(3);
    expect(found.every((p) => p.book.name.toLowerCase().startsWith('jo'))).toBe(true);
  });

  it('ignores words that are not books', () => {
    expect(findPassages('grace')).toEqual([]);
    expect(findPassages('j')).toEqual([]);
    expect(findPassages('')).toEqual([]);
    expect(findPassages('love one another')).toEqual([]);
  });
});
