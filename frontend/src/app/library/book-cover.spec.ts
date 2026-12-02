import { sizedGoogleCover } from './book-cover';

describe('sizedGoogleCover', () => {
  const google =
    'https://books.google.com/books/content?id=abc&printsec=frontcover&img=1&zoom=1&source=gbs_api';

  it('asks Google Books for the cover at the width it is shown', () => {
    expect(sizedGoogleCover(google, 600)).toBe(`${google}&fife=w600`);
    expect(sizedGoogleCover(`${google}&fife=w300`, 600)).toBe(`${google}&fife=w600`);
  });

  it('leaves other covers as they are', () => {
    const other = 'https://covers.openlibrary.org/b/id/1-M.jpg';
    expect(sizedGoogleCover(other, 600)).toBe(other);
  });
});
