using BibleStudy.Application.DTOs;

namespace BibleStudy.Application.Interfaces;

public interface IBookSearchProvider
{
    Task<IReadOnlyList<BookSearchResultDto>> SearchAsync(string query);
}
