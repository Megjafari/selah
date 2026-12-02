namespace BibleStudy.Domain.Entities;

public class User
{
    public int Id { get; set; }
    public string Email { get; set; } = string.Empty;
    public string Username { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public bool HasOnboarded { get; set; }
    // Empty for accounts that only sign in with Google.
    public string PasswordHash { get; set; } = string.Empty;

    // Google's stable account id ("sub"), set once the account signs in with Google.
    public string? GoogleSubject { get; set; }

    // Category ids chosen for Discover in the library (see DiscoverCategories).
    public List<string> DiscoverCategories { get; set; } = [];
    public DateTime CreatedAt { get; set; }

    public ICollection<Plan> Plans { get; set; } = new List<Plan>();
    public ICollection<Note> Notes { get; set; } = new List<Note>();
    public ICollection<Board> Boards { get; set; } = new List<Board>();
    public ICollection<LibraryBook> LibraryBooks { get; set; } = new List<LibraryBook>();
    public ICollection<RefreshToken> RefreshTokens { get; set; } = new List<RefreshToken>();
    public ICollection<Highlight> Highlights { get; set; } = new List<Highlight>();
    public ICollection<ChapterProgress> ChapterProgress { get; set; } = new List<ChapterProgress>();
    public ICollection<ReadingActivity> ReadingActivities { get; set; } = new List<ReadingActivity>();
}