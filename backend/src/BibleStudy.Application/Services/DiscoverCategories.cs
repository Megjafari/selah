namespace BibleStudy.Application.Services;

// A category users can follow in Discover. GoogleQuery is a Google Books
// search; OpenLibrarySubject is used when Google Books is not set up.
public record DiscoverCategory(string Id, string Label, string Group, string GoogleQuery, string OpenLibrarySubject);

public static class DiscoverCategories
{
    public const string Faith = "Faith";
    public const string General = "General";

    public static readonly IReadOnlyList<DiscoverCategory> All =
    [
        new("bible-study", "Bible study", Faith, "subject:religion \"bible study\"", "bible_study"),
        new("theology", "Theology", Faith, "subject:religion theology", "theology"),
        new("christian-living", "Christian living", Faith, "subject:religion \"christian life\"", "christian_life"),
        new("prayer", "Prayer", Faith, "subject:religion prayer", "prayer"),
        new("devotional", "Devotional", Faith, "subject:religion devotional", "devotional_literature"),
        new("apologetics", "Apologetics", Faith, "subject:religion apologetics", "apologetics"),
        new("church-history", "Church history", Faith, "subject:religion \"church history\"", "church_history"),
        new("christian-biography", "Christian biography", Faith, "subject:biography christian", "christian_biography"),
        new("christian-fiction", "Christian fiction", Faith, "subject:fiction christian", "christian_fiction"),

        new("classics", "Classics", General, "subject:fiction classics", "classic_literature"),
        new("fiction", "Fiction", General, "subject:fiction novel", "fiction"),
        new("fantasy", "Fantasy", General, "subject:fiction fantasy", "fantasy"),
        new("history", "History", General, "subject:history", "history"),
        new("biography", "Biography", General, "subject:\"biography & autobiography\"", "biography"),
        new("philosophy", "Philosophy", General, "subject:philosophy", "philosophy"),
        new("psychology", "Psychology", General, "subject:psychology", "psychology"),
        new("self-help", "Personal growth", General, "subject:\"self-help\"", "self-help"),
        new("science", "Science", General, "subject:science", "science"),
        new("poetry", "Poetry", General, "subject:poetry", "poetry"),
        new("business", "Business", General, "subject:\"business & economics\"", "business"),
        new("children", "Children", General, "subject:\"juvenile fiction\"", "juvenile_fiction"),
    ];

    public static DiscoverCategory? Find(string id) => All.FirstOrDefault(c => c.Id == id);
}
