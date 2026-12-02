using BibleStudy.Application.DTOs;

namespace BibleStudy.Application.Interfaces;

// A short biography and a photo of an author, looked up by name.
public interface IAuthorInfoProvider
{
    // Null when no page about a writer by that name is found.
    Task<AuthorInfoDto?> FindAsync(string name);
}
