using BibleStudy.Application.DTOs;
using BibleStudy.Application.Exceptions;
using BibleStudy.Application.Interfaces;
using BibleStudy.Domain.Entities;

namespace BibleStudy.Application.Services;

public class ReadingService : IReadingService
{
    private readonly IReadingRepository _readingRepository;
    private readonly IPlanRepository _planRepository;
    private readonly IReadingProgressService _progressService;
    private readonly ICurrentUser _currentUser;

    public ReadingService(
        IReadingRepository readingRepository,
        IPlanRepository planRepository,
        IReadingProgressService progressService,
        ICurrentUser currentUser)
    {
        _readingRepository = readingRepository;
        _planRepository = planRepository;
        _progressService = progressService;
        _currentUser = currentUser;
    }

    public async Task<IEnumerable<ReadingDto>> GetByPlanIdAsync(int planId)
    {
        await GetOwnedPlanAsync(planId);
        var readings = await _readingRepository.GetByPlanIdAsync(planId);
        return readings.OrderBy(r => r.DayNumber).ThenBy(r => r.Id).Select(MapToDto);
    }

    public async Task<ReadingDto> CreateAsync(CreateReadingDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Book))
            throw new ArgumentException("Book is required.");

        if (dto.StartChapter <= 0 || dto.EndChapter <= 0)
            throw new ArgumentException("Chapters must be greater than zero.");

        if (dto.EndChapter < dto.StartChapter)
            throw new ArgumentException("End chapter cannot be before start chapter.");

        // Make sure the plan exists, and is the caller's, before attaching a reading to it.
        await GetOwnedPlanAsync(dto.PlanId);

        var reading = new Reading
        {
            PlanId = dto.PlanId,
            Book = dto.Book,
            StartChapter = dto.StartChapter,
            EndChapter = dto.EndChapter,
            DayNumber = dto.DayNumber,
            IsRead = false
        };

        var created = await _readingRepository.AddAsync(reading);
        return MapToDto(created);
    }

    // Checking a reading off also counts its chapters as read today (those not
    // read already). Unchecking leaves them read: they were still read.
    public async Task ToggleReadAsync(int id)
    {
        var reading = await GetOwnedReadingAsync(id);

        reading.IsRead = !reading.IsRead;
        reading.ReadAt = reading.IsRead ? DateTime.UtcNow : null;

        await _readingRepository.UpdateAsync(reading);

        if (reading.IsRead)
        {
            await _progressService.MarkBookReadAsync(new MarkBookReadDto(
                reading.Book,
                Enumerable.Range(reading.StartChapter, reading.EndChapter - reading.StartChapter + 1)));
        }
    }

    public async Task DeleteAsync(int id)
    {
        var reading = await GetOwnedReadingAsync(id);
        await _readingRepository.DeleteAsync(reading);
    }

    private async Task<Plan> GetOwnedPlanAsync(int planId)
    {
        var plan = await _planRepository.GetByIdAsync(planId);
        if (plan is null || plan.UserId != _currentUser.UserId)
            throw new NotFoundException($"Plan with id {planId} was not found.");

        return plan;
    }

    // Another user's reading is reported as missing, like a missing one.
    private async Task<Reading> GetOwnedReadingAsync(int id)
    {
        var reading = await _readingRepository.GetByIdAsync(id);
        var plan = reading is null ? null : await _planRepository.GetByIdAsync(reading.PlanId);
        if (reading is null || plan is null || plan.UserId != _currentUser.UserId)
            throw new NotFoundException($"Reading with id {id} was not found.");

        return reading;
    }

    private static ReadingDto MapToDto(Reading r)
        => new(r.Id, r.PlanId, r.Book, r.StartChapter, r.EndChapter,
               r.DayNumber, r.IsRead, r.ReadAt);
}
