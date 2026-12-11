using BibleStudy.Application.DTOs;

namespace BibleStudy.Application.Interfaces;

public interface IApiKeyService
{
    Task<IReadOnlyList<ApiKeyDto>> GetAllAsync();
    Task<CreatedApiKeyDto> CreateAsync(CreateApiKeyDto dto);
    Task DeleteAsync(int id);
}
