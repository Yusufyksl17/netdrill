import { describe, expect, it } from 'vitest';
import {
  deriveCards,
  dueForecast,
  examCapDays,
  isDue,
  overdueDays,
  retrievability,
  type ReviewLike,
} from '@/core/srs/scheduler';

/** Local time on a given day, so tests do not depend on the machine's time zone. */
const at = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h);
const review = (when: Date, rating: ReviewLike['rating'], questionId = 'q1'): ReviewLike => ({
  questionId,
  answeredAt: when.toISOString(),
  rating,
});

describe('scheduler (spec §6.1, §6.4)', () => {
  it('builds one card per template by replaying attempts', () => {
    const cards = deriveCards([
      review(at(2026, 10, 1), 3, 'a'),
      review(at(2026, 10, 1), 1, 'b'),
      review(at(2026, 10, 4), 3, 'a'),
    ]);
    expect([...cards.keys()].sort()).toEqual(['a', 'b']);
    expect(cards.get('a')!.reps).toBe(2);
    expect(cards.get('b')!.lapses).toBe(0);
  });

  it('replays in time order whatever the input order', () => {
    const list = [
      review(at(2026, 10, 4), 3),
      review(at(2026, 10, 1), 1),
      review(at(2026, 10, 2), 3),
    ];
    const a = deriveCards(list).get('q1')!;
    const b = deriveCards([...list].reverse()).get('q1')!;
    expect(a.due.getTime()).toBe(b.due.getTime());
    expect(a.stability).toBe(b.stability);
  });

  it('schedules whole days: an answer today is due on a following day, not later today', () => {
    for (const rating of [1, 2, 3, 4] as const) {
      const card = deriveCards([review(at(2026, 10, 1, 22), rating)]).get('q1')!;
      expect(isDue(card, at(2026, 10, 1, 23))).toBe(false);
    }
    // Again: due the next day, from the morning on (spec §9 P4: due items appear on following days).
    const again = deriveCards([review(at(2026, 10, 1, 22), 1)]).get('q1')!;
    expect(isDue(again, at(2026, 10, 2, 7))).toBe(true);
  });

  it('better ratings give longer intervals', () => {
    const due = (r: ReviewLike['rating']) =>
      deriveCards([review(at(2026, 10, 1), r)])
        .get('q1')!
        .due.getTime();
    expect(due(1)).toBeLessThan(due(2));
    expect(due(2)).toBeLessThan(due(3));
    expect(due(3)).toBeLessThan(due(4));
  });

  it('counts overdue days', () => {
    const card = deriveCards([review(at(2026, 10, 1), 1)]).get('q1')!;
    expect(overdueDays(card, at(2026, 10, 2))).toBe(0);
    expect(overdueDays(card, at(2026, 10, 5))).toBe(3);
  });

  it('caps intervals at the exam date (spec §6.4)', () => {
    const now = at(2026, 10, 1, 12);
    expect(examCapDays('2026-10-11', now)).toBe(10);
    expect(examCapDays('2026-10-01', now)).toBe(1);
    expect(examCapDays('2026-09-01', now)).toBeUndefined();
    expect(examCapDays('', now)).toBeUndefined();
    const free = deriveCards([review(at(2026, 10, 1), 4)]).get('q1')!;
    expect(free.due > at(2026, 10, 4)).toBe(true);
    const capped = deriveCards([review(at(2026, 10, 1), 4)], {
      examDate: '2026-10-04',
      now,
    }).get('q1')!;
    // Reviewed at least once before exam day.
    expect(capped.due < at(2026, 10, 4, 0)).toBe(true);
    expect(isDue(capped, at(2026, 10, 3))).toBe(true);
  });

  it('memory (retrievability) fades with time', () => {
    const card = deriveCards([review(at(2026, 10, 1), 3)]).get('q1')!;
    const soon = retrievability(card, at(2026, 10, 2));
    const later = retrievability(card, at(2026, 11, 1));
    expect(soon).toBeGreaterThan(0.9);
    expect(later).toBeLessThan(soon);
  });

  it('forecasts due reviews for 7 days, overdue counted today', () => {
    const cards = deriveCards([
      review(at(2026, 9, 20), 1, 'old'),
      review(at(2026, 10, 1), 1, 'tomorrow'),
    ]);
    const f = dueForecast(cards.values(), at(2026, 10, 1, 12));
    expect(f).toHaveLength(7);
    expect(f[0]!.due).toBe(1);
    expect(f[1]!.due).toBe(1);
  });
});
