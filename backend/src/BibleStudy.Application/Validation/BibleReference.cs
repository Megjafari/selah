using System.Text.RegularExpressions;

namespace BibleStudy.Application.Validation;

public static partial class BibleReference
{
    public const int MaxChapter = 150;

    // USFM book ids as used by API.Bible: GEN, EXO, 1SA, 2KI, JHN, ...
    [GeneratedRegex("^[1-4]?[A-Z]{2,3}$")]
    private static partial Regex BookIdPattern();

    public static bool IsValidBook(string? book) =>
        !string.IsNullOrEmpty(book) && BookIdPattern().IsMatch(book);

    // Returns true when a complete reference is given, false when none is,
    // and throws when it is partial or out of range.
    public static bool Validate(string? book, int? chapter, int? startVerse, int? endVerse)
    {
        var parts = new object?[] { book, chapter, startVerse, endVerse };
        if (parts.All(p => p is null))
            return false;

        if (parts.Any(p => p is null))
            throw new ArgumentException(
                "A Bible reference needs book, chapter, startVerse and endVerse together (or none of them).");

        if (!IsValidBook(book))
            throw new ArgumentException("Book must be a USFM book id such as GEN, JHN or 1SA.");

        if (chapter is < 1 or > MaxChapter)
            throw new ArgumentException($"Chapter must be between 1 and {MaxChapter}.");

        if (startVerse < 1)
            throw new ArgumentException("Start verse must be greater than zero.");

        if (endVerse < startVerse)
            throw new ArgumentException("End verse cannot be before start verse.");

        return true;
    }
}
