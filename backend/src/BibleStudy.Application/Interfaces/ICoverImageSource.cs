namespace BibleStudy.Application.Interfaces;

// A small copy of a book's cover, fetched for the browser: Google Books
// covers carry no CORS headers, so a page cannot read their colours itself.
public interface ICoverImageSource
{
    // Null when the book has no cover or it could not be read.
    Task<CoverImage?> GetThumbnailAsync(string? coverUrl, int? coverId);
}

public record CoverImage(byte[] Bytes, string ContentType);
