namespace BibleStudy.Domain.Entities;

public class ReadingActivity
{
    public int Id { get; set; }
    public DateOnly Date { get; set; }
    public int ChaptersRead { get; set; }

    public int UserId { get; set; }
    public User User { get; set; } = null!;
}