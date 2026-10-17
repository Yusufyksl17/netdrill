import { FREEZES_PER_WEEK } from '../srs/config';
import { localDate } from './stats';

/**
 * Daily goal and streak (spec §3.7): the streak counts days on which the goal was met. One
 * missed day per calendar week (Monday to Sunday) is covered by a freeze automatically, so
 * the streak does not reset. Derived from the attempt log, like everything else.
 */

export type DayState = 'met' | 'freeze' | 'missed';

export interface StreakInfo {
  goal: number;
  /** Answers today. */
  today: number;
  goalMetToday: boolean;
  /** Days in the current streak (today counts once the goal is met). */
  current: number;
  best: number;
  /** A freeze is still available for this week. */
  freezeLeft: boolean;
  /** State of each day from the first goal day to yesterday, plus today when met. */
  days: Map<string, DayState>;
}

/** Monday of the week of `d`, as `YYYY-MM-DD`. */
function weekOf(d: Date): string {
  const monday = new Date(d);
  monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return localDate(monday);
}

export function computeStreak(
  attempts: readonly { answeredAt: string }[],
  goal: number,
  now: Date = new Date(),
): StreakInfo {
  const perDay = new Map<string, number>();
  for (const a of attempts) {
    const date = localDate(new Date(a.answeredAt));
    perDay.set(date, (perDay.get(date) ?? 0) + 1);
  }
  const todayKey = localDate(now);
  const today = perDay.get(todayKey) ?? 0;
  const metDates = [...perDay].filter(([, n]) => n >= goal).map(([d]) => d);
  metDates.sort();
  const days = new Map<string, DayState>();
  const freezesUsed = new Map<string, number>();
  let current = 0;
  let best = 0;

  if (metDates.length > 0) {
    const [y, m, dd] = metDates[0]!.split('-').map(Number) as [number, number, number];
    for (let d = new Date(y, m - 1, dd); localDate(d) <= todayKey; d.setDate(d.getDate() + 1)) {
      const key = localDate(d);
      if ((perDay.get(key) ?? 0) >= goal) {
        current++;
        best = Math.max(best, current);
        days.set(key, 'met');
      } else if (key === todayKey) {
        // Today is not over yet: the streak is kept until the day ends.
      } else {
        const week = weekOf(d);
        const used = freezesUsed.get(week) ?? 0;
        if (current > 0 && used < FREEZES_PER_WEEK) {
          freezesUsed.set(week, used + 1);
          days.set(key, 'freeze');
        } else {
          current = 0;
          days.set(key, 'missed');
        }
      }
    }
  }

  return {
    goal,
    today,
    goalMetToday: today >= goal,
    current,
    best,
    freezeLeft: (freezesUsed.get(weekOf(now)) ?? 0) < FREEZES_PER_WEEK,
    days,
  };
}
