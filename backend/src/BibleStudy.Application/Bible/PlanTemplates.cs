namespace BibleStudy.Application.Bible;

public record PlanTemplate(string Id, string Title, string Description, int Days, IReadOnlyList<string> Books);

public record PlannedReading(int DayNumber, string Book, int StartChapter, int EndChapter);

// Ready-made reading plans. Each spreads the chapters of its books evenly
// over its days, in Bible order; a day that crosses into the next book gets
// one reading per book.
public static class PlanTemplates
{
    private static readonly string[] Gospels = ["MAT", "MRK", "LUK", "JHN"];

    public static readonly IReadOnlyList<PlanTemplate> All =
    [
        new("bible-year", "The Bible in a year",
            "Every book from Genesis to Revelation, about three chapters a day.",
            365, BibleStructure.Books.Select(b => b.Id).ToList()),
        new("nt-90", "The New Testament in 90 days",
            "From Matthew to Revelation in three months, about three chapters a day.",
            90, BibleStructure.Books.Where(b => b.Testament == "NT").Select(b => b.Id).ToList()),
        new("gospels-30", "The Gospels in 30 days",
            "The life of Jesus in Matthew, Mark, Luke and John, three chapters a day.",
            30, Gospels),
        new("paul-30", "Paul's letters in a month",
            "Romans to Philemon, about three chapters a day.",
            30, Range("ROM", "PHM")),
        new("psalms-30", "Psalms in a month",
            "All 150 psalms, five a day.",
            30, ["PSA"]),
        new("proverbs-31", "A proverb a day",
            "One chapter of Proverbs for each day of the month.",
            31, ["PRO"]),
    ];

    public static PlanTemplate? Find(string id) => All.FirstOrDefault(t => t.Id == id);

    public static int ChapterCount(PlanTemplate template)
        => template.Books.Sum(id => BibleStructure.Books.First(b => b.Id == id).Chapters);

    public static IReadOnlyList<PlannedReading> Build(PlanTemplate template)
    {
        var chapters = template.Books
            .SelectMany(id => Enumerable.Range(1, BibleStructure.Books.First(b => b.Id == id).Chapters)
                .Select(chapter => (Book: id, Chapter: chapter)))
            .ToList();

        var readings = new List<PlannedReading>();
        for (var day = 0; day < template.Days; day++)
        {
            var from = day * chapters.Count / template.Days;
            var to = (day + 1) * chapters.Count / template.Days;
            foreach (var group in chapters.Skip(from).Take(to - from).GroupBy(c => c.Book))
            {
                readings.Add(new PlannedReading(
                    day + 1, group.Key, group.First().Chapter, group.Last().Chapter));
            }
        }
        return readings;
    }

    private static List<string> Range(string first, string last)
    {
        var ids = BibleStructure.Books.Select(b => b.Id).ToList();
        return ids.GetRange(ids.IndexOf(first), ids.IndexOf(last) - ids.IndexOf(first) + 1);
    }
}
