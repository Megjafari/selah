using BibleStudy.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace BibleStudy.Infrastructure.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }

    public DbSet<Plan> Plans => Set<Plan>();
    public DbSet<Reading> Readings => Set<Reading>();
    public DbSet<Note> Notes => Set<Note>();
    public DbSet<Board> Boards => Set<Board>();
    public DbSet<BoardNote> BoardNotes => Set<BoardNote>();
    public DbSet<LibraryBook> LibraryBooks => Set<LibraryBook>();
    public DbSet<CanvasElement> CanvasElements => Set<CanvasElement>();
    public DbSet<User> Users => Set<User>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<ApiKey> ApiKeys => Set<ApiKey>();
    public DbSet<Highlight> Highlights => Set<Highlight>();
    public DbSet<ChapterProgress> ChapterProgress => Set<ChapterProgress>();
    public DbSet<ReadingActivity> ReadingActivities => Set<ReadingActivity>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Plan>()
            .HasMany(p => p.Readings)
            .WithOne(r => r.Plan)
            .HasForeignKey(r => r.PlanId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<User>()
            .HasMany(u => u.Plans)
            .WithOne(p => p.User)
            .HasForeignKey(p => p.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<User>()
            .HasMany(u => u.Notes)
            .WithOne(n => n.User)
            .HasForeignKey(n => n.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<User>()
            .HasMany(u => u.Highlights)
            .WithOne(h => h.User)
            .HasForeignKey(h => h.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<User>()
            .HasMany(u => u.ChapterProgress)
            .WithOne(cp => cp.User)
            .HasForeignKey(cp => cp.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<User>()
            .HasMany(u => u.ReadingActivities)
            .WithOne(ra => ra.User)
            .HasForeignKey(ra => ra.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<User>()
            .HasMany(u => u.RefreshTokens)
            .WithOne(rt => rt.User)
            .HasForeignKey(rt => rt.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<ApiKey>(key =>
        {
            key.HasOne(k => k.User).WithMany().HasForeignKey(k => k.UserId).OnDelete(DeleteBehavior.Cascade);
            key.Property(k => k.Name).HasMaxLength(50);
            key.Property(k => k.KeyHash).HasMaxLength(64);
            key.HasIndex(k => k.KeyHash).IsUnique();
        });

        modelBuilder.Entity<User>()
            .HasMany(u => u.Boards)
            .WithOne(b => b.User)
            .HasForeignKey(b => b.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<User>()
            .HasMany(u => u.LibraryBooks)
            .WithOne(lb => lb.User)
            .HasForeignKey(lb => lb.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        // Existing users start with no Discover categories.
        modelBuilder.Entity<User>()
            .Property(u => u.DiscoverCategories)
            .HasDefaultValueSql("'{}'");

        modelBuilder.Entity<LibraryBook>(book =>
        {
            book.Property(b => b.OpenLibraryKey).HasMaxLength(20);
            book.Property(b => b.GoogleBooksId).HasMaxLength(20);
            book.Property(b => b.CoverUrl).HasMaxLength(500);
            book.Property(b => b.Publisher).HasMaxLength(200);
            book.Property(b => b.Description).HasMaxLength(4000);
            book.Property(b => b.Categories).HasMaxLength(300);

            // Each Google Books edition at most once per user.
            book.HasIndex(b => new { b.UserId, b.GoogleBooksId })
                .IsUnique()
                .HasFilter("\"GoogleBooksId\" IS NOT NULL");
            book.Property(b => b.Title).HasMaxLength(300).IsRequired();
            book.Property(b => b.Authors).HasMaxLength(300);
            book.Property(b => b.Status).HasConversion<string>().HasMaxLength(20);

            // Each Open Library work at most once per user; hand-added books are free.
            book.HasIndex(b => new { b.UserId, b.OpenLibraryKey })
                .IsUnique()
                .HasFilter("\"OpenLibraryKey\" IS NOT NULL");
            book.HasIndex(b => new { b.UserId, b.Status });

            book.Property(b => b.Rating).HasPrecision(2, 1);
            book.ToTable(t => t.HasCheckConstraint(
                "CK_LibraryBooks_Rating",
                "\"Rating\" IS NULL OR (\"Rating\" BETWEEN 0.5 AND 5 AND \"Rating\" * 2 = floor(\"Rating\" * 2))"));
        });

        modelBuilder.Entity<Note>(note =>
        {
            note.Property(n => n.Kind)
                .HasConversion<string>()
                .HasMaxLength(20);
            note.Property(n => n.Attribution).HasMaxLength(300);
            note.Property(n => n.Workspace).HasConversion<string>().HasMaxLength(20);

            // A Bible reference is all-or-nothing.
            note.ToTable(t => t.HasCheckConstraint(
                "CK_Notes_BibleReference",
                "(\"Book\" IS NULL AND \"Chapter\" IS NULL AND \"StartVerse\" IS NULL AND \"EndVerse\" IS NULL) OR " +
                "(\"Book\" IS NOT NULL AND \"Chapter\" IS NOT NULL AND \"StartVerse\" IS NOT NULL AND \"EndVerse\" IS NOT NULL)"));

            // A note on a verse always belongs to the Bible workspace.
            note.ToTable(t => t.HasCheckConstraint(
                "CK_Notes_BibleReferenceWorkspace",
                "\"Book\" IS NULL OR \"Workspace\" = 'Bible'"));

            // A note on a library book always belongs to the Library workspace.
            note.ToTable(t => t.HasCheckConstraint(
                "CK_Notes_LibraryBookWorkspace",
                "\"LibraryBookId\" IS NULL OR \"Workspace\" = 'Library'"));

            note.Property(n => n.Location).HasMaxLength(100);

            // Removing a book from the library keeps its notes as standalone Library notes.
            note.HasOne(n => n.LibraryBook)
                .WithMany(lb => lb.Notes)
                .HasForeignKey(n => n.LibraryBookId)
                .OnDelete(DeleteBehavior.SetNull);

            note.HasIndex(n => new { n.UserId, n.Book, n.Chapter });
            note.HasIndex(n => new { n.UserId, n.Workspace });
        });

        modelBuilder.Entity<Board>(board =>
        {
            board.Property(b => b.Name).HasMaxLength(100).IsRequired();
            board.Property(b => b.NormalizedName).HasMaxLength(100).IsRequired();
            board.Property(b => b.Description).HasMaxLength(1000);
            board.Property(b => b.Workspace).HasConversion<string>().HasMaxLength(20);
            board.Property(b => b.Kind).HasConversion<string>().HasMaxLength(20);
            board.Property(b => b.BookRef).HasMaxLength(100);

            // Names are unique per workspace among the user's own boards;
            // each book has at most one book board.
            board.HasIndex(b => new { b.UserId, b.Workspace, b.NormalizedName })
                .IsUnique()
                .HasFilter("\"Kind\" = 'Board'");
            board.HasIndex(b => new { b.UserId, b.Workspace, b.BookRef })
                .IsUnique()
                .HasFilter("\"Kind\" = 'Book'");
            board.HasIndex(b => b.LibraryBookId)
                .IsUnique()
                .HasFilter("\"LibraryBookId\" IS NOT NULL");

            // A book board is for exactly one book: a Bible book or a library book.
            board.ToTable(t => t.HasCheckConstraint(
                "CK_Boards_BookRef",
                "(\"Kind\" = 'Book' AND ((\"BookRef\" IS NOT NULL) <> (\"LibraryBookId\" IS NOT NULL))) OR " +
                "(\"Kind\" = 'Board' AND \"BookRef\" IS NULL AND \"LibraryBookId\" IS NULL)"));

            board.HasOne(b => b.LibraryBook)
                .WithMany()
                .HasForeignKey(b => b.LibraryBookId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        // A board's drawings go with the board.
        modelBuilder.Entity<CanvasElement>(element =>
        {
            element.HasKey(e => e.Id);
            element.Property(e => e.Id).ValueGeneratedNever();
            element.Property(e => e.Type).HasConversion<string>().HasMaxLength(20);
            element.Property(e => e.Data).HasColumnType("jsonb").IsRequired();
            element.HasOne(e => e.Board)
                .WithMany(b => b.CanvasElements)
                .HasForeignKey(e => e.BoardId)
                .OnDelete(DeleteBehavior.Cascade);
            element.HasIndex(e => e.BoardId);
        });

        // Deleting a board or a note removes only the link, never the other side.
        modelBuilder.Entity<BoardNote>(link =>
        {
            link.HasKey(bn => new { bn.BoardId, bn.NoteId });
            link.HasOne(bn => bn.Board)
                .WithMany(b => b.BoardNotes)
                .HasForeignKey(bn => bn.BoardId)
                .OnDelete(DeleteBehavior.Cascade);
            link.HasOne(bn => bn.Note)
                .WithMany(n => n.BoardNotes)
                .HasForeignKey(bn => bn.NoteId)
                .OnDelete(DeleteBehavior.Cascade);
            link.HasIndex(bn => bn.NoteId);
        });

        // Email and username must be unique across users.
        modelBuilder.Entity<User>()
            .HasIndex(u => u.Email)
            .IsUnique();

        modelBuilder.Entity<User>()
            .HasIndex(u => u.Username)
            .IsUnique();

        // One Selah account per Google account.
        modelBuilder.Entity<User>(user =>
        {
            user.Property(u => u.GoogleSubject).HasMaxLength(255);
            user.HasIndex(u => u.GoogleSubject)
                .IsUnique()
                .HasFilter("\"GoogleSubject\" IS NOT NULL");
        });
    }
}