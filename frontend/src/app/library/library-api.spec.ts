import { coverUrl, fromSearchResult, toUpdate, LibraryBook } from './library-api';

describe('library-api helpers', () => {
  it('builds Open Library cover URLs, or null without a cover', () => {
    expect(coverUrl(123, 'S')).toBe('https://covers.openlibrary.org/b/id/123-S.jpg');
    expect(coverUrl(null)).toBeNull();
  });

  it('turns a search result into a new book', () => {
    expect(
      fromSearchResult({
        key: 'OL1W',
        title: 'The Story of Philosophy',
        authors: ['Will Durant', 'Ariel Durant'],
        firstPublishYear: 1926,
        coverId: 9,
        pageCount: null,
      }),
    ).toEqual({
      title: 'The Story of Philosophy',
      authors: 'Will Durant, Ariel Durant',
      openLibraryKey: 'OL1W',
      coverId: 9,
      firstPublishYear: 1926,
      pageCount: null,
    });
  });

  it('builds a full update that keeps unchanged fields', () => {
    const book = {
      title: 'Walden',
      authors: 'Thoreau',
      status: 'reading',
      rating: 4,
    } as LibraryBook;
    expect(toUpdate(book, { rating: null })).toEqual({
      title: 'Walden',
      authors: 'Thoreau',
      status: 'reading',
      rating: null,
    });
  });
});
