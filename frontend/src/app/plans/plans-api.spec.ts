import { PlanEntry, Reading, dayOf, formatReading, groupDays, statusOf } from './plans-api';

const reading = (id: number, day: number, isRead = false, book = 'MAT', from = 1, to = 2) =>
  ({
    id,
    planId: 1,
    book,
    startChapter: from,
    endChapter: to,
    dayNumber: day,
    isRead,
    readAt: null,
  }) as Reading;

const plan = {
  id: 1,
  title: 'The Gospels in 30 days',
  description: null,
  startDate: '2026-12-01T00:00:00Z',
  createdAt: '2026-12-01T10:00:00Z',
};

describe('plans-api helpers', () => {
  it('counts days from the start date, day 1 on the start date', () => {
    expect(dayOf(plan, new Date(2026, 11, 1, 23, 0))).toBe(1);
    expect(dayOf(plan, new Date(2026, 11, 4, 8, 0))).toBe(4);
    expect(dayOf(plan, new Date(2026, 10, 30))).toBe(0);
  });

  it('groups readings into days, done when all of the day is read', () => {
    const days = groupDays([reading(3, 2), reading(1, 1, true), reading(2, 1, false, 'MRK', 1, 1)]);
    expect(days.map((d) => [d.day, d.readings.map((r) => r.id), d.done])).toEqual([
      [1, [1, 2], false],
      [2, [3], false],
    ]);
  });

  it('names readings with the book and chapters', () => {
    expect(formatReading({ book: 'MAT', startChapter: 27, endChapter: 28 })).toBe('Matthew 27–28');
    expect(formatReading({ book: 'PSA', startChapter: 5, endChapter: 5 })).toBe('Psalms 5');
  });

  it('knows today, the progress and the days to catch up', () => {
    const entry: PlanEntry = {
      plan,
      days: groupDays([reading(1, 1, true), reading(2, 2), reading(3, 3), reading(4, 4, true)]),
    };

    const s = statusOf(entry, new Date(2026, 11, 4));
    expect(s.day).toBe(4);
    expect(s.today!.readings[0].id).toBe(4);
    expect(s.doneDays).toBe(2);
    expect(s.percent).toBe(50);
    expect(s.behind).toBe(2);
    expect(s.finished).toBe(false);
  });
});
