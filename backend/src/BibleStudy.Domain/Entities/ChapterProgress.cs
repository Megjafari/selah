namespace BibleStudy.Domain.Entities;

public class ChapterProgress
{
    public int Id { get; set; }
    public string Book { get; set; } = string.Empty;
    public int Chapter { get; set; }
    public DateTime ReadAt { get; set; }

    public int UserId { get; set; }
    public User User { get; set; } = null!;
}