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
    public DbSet<User> Users => Set<User>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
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

        modelBuilder.Entity<User>()
            .HasMany(u => u.Boards)
            .WithOne(b => b.User)
            .HasForeignKey(b => b.UserId)
            .OnDelete(DeleteBehavior.Cascade);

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

            board.ToTable(t => t.HasCheckConstraint(
                "CK_Boards_BookRef",
                "(\"Kind\" = 'Book' AND \"BookRef\" IS NOT NULL) OR (\"Kind\" = 'Board' AND \"BookRef\" IS NULL)"));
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
    }
}