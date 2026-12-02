import { coverUrl, fromSearchResult, toUpdate, LibraryBook, authorNames } from './library-api';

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
    ).toMatchObject({
      title: 'The Story of Philosophy',
      authors: 'Will Durant, Ariel Durant',
      openLibraryKey: 'OL1W',
      googleBooksId: null,
      coverId: 9,
      firstPublishYear: 1926,
      pageCount: null,
    });
  });

  it('keeps the Google Books edition, publisher and description', () => {
    const book = fromSearchResult(
      {
        key: 'SNh4DwAAQBAJ',
        googleBooksId: 'SNh4DwAAQBAJ',
        title: 'Crime and Punishment',
        authors: ['Fyodor Dostoevsky'],
        firstPublishYear: 2003,
        coverId: null,
        coverUrl: 'https://books.google.com/books/content?id=SNh4DwAAQBAJ',
        pageCount: 720,
        publisher: 'Penguin Classics',
        description: 'A young man commits a murder.',
        categories: ['Fiction', 'Classics'],
      },
      'wantToRead',
    );
    expect(book).toMatchObject({
      openLibraryKey: null,
      googleBooksId: 'SNh4DwAAQBAJ',
      coverUrl: 'https://books.google.com/books/content?id=SNh4DwAAQBAJ',
      publisher: 'Penguin Classics',
      description: 'A young man commits a murder.',
      categories: 'Fiction, Classics',
      status: 'wantToRead',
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

  it('picks the first two author names to look up', () => {
    expect(authorNames('C. S. Lewis, Walter Hooper; Someone Else')).toEqual([
      'C. S. Lewis',
      'Walter Hooper',
    ]);
    expect(authorNames('Ann & Bob')).toEqual(['Ann', 'Bob']);
    expect(authorNames(null)).toEqual([]);
  });
});
