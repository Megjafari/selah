namespace BibleStudy.Application.Services;

// A category users can follow in Discover. GoogleQuery is a Google Books
// search, mostly a bookshop (BISAC) category such as "Fiction / Classics",
// which gives far better books than a plain word; OpenLibrarySubject is used
// when Google Books is not set up.
public record DiscoverCategory(string Id, string Label, string Group, string GoogleQuery, string OpenLibrarySubject);

public static class DiscoverCategories
{
    public const string Faith = "Faith";
    public const string General = "General";

    public static readonly IReadOnlyList<DiscoverCategory> All =
    [
        new("bible-study", "Bible study", Faith, "subject:\"Religion / Biblical Studies / Bible Study Guides\"", "bible_study"),
        new("theology", "Theology", Faith, "subject:\"Religion / Christian Theology / Systematic\"", "theology"),
        new("christian-living", "Christian living", Faith, "subject:\"Religion / Christian Living / Spiritual Growth\"", "christian_life"),
        new("prayer", "Prayer", Faith, "subject:\"Religion / Christian Living / Prayer\"", "prayer"),
        new("devotional", "Devotional", Faith, "subject:\"Religion / Devotional\"", "devotional_literature"),
        new("apologetics", "Apologetics", Faith, "subject:\"Religion / Christian Theology / Apologetics\"", "apologetics"),
        new("church-history", "Church history", Faith, "subject:religion \"church history\"", "church_history"),
        new("christian-biography", "Christian biography", Faith, "subject:\"Biography & Autobiography / Religious\" christian", "christian_biography"),
        new("christian-fiction", "Christian fiction", Faith, "subject:\"Fiction / Christian / Historical\"", "christian_fiction"),

        new("classics", "Classics", General, "subject:\"Fiction / Classics\"", "classic_literature"),
        new("fiction", "Fiction", General, "subject:\"Fiction / Literary\"", "fiction"),
        new("fantasy", "Fantasy", General, "subject:\"Fiction / Fantasy / Epic\"", "fantasy"),
        new("history", "History", General, "subject:\"History / World\"", "history"),
        new("biography", "Biography", General, "subject:\"biography & autobiography\"", "biography"),
        new("philosophy", "Philosophy", General, "subject:philosophy", "philosophy"),
        new("psychology", "Psychology", General, "subject:\"Psychology / General\"", "psychology"),
        new("self-help", "Personal growth", General, "subject:\"Self-Help / Personal Growth / General\"", "self-help"),
        new("science", "Science", General, "subject:\"Science / General\"", "science"),
        new("poetry", "Poetry", General, "subject:\"Poetry / General\"", "poetry"),
        new("business", "Business", General, "subject:\"Business & Economics / Leadership\"", "business"),
        new("children", "Children", General, "subject:\"juvenile fiction\"", "juvenile_fiction"),
    ];

    public static DiscoverCategory? Find(string id) => All.FirstOrDefault(c => c.Id == id);
}
