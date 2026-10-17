import { describe, expect, it } from 'vitest';
import { computeStreak } from '@/core/stats/streak';

const day = (d: number, h = 10) => new Date(2026, 9, d, h); // October 2026; the 5th is a Monday
const answers = (d: number, n: number) =>
  Array.from({ length: n }, (_, i) => ({ answeredAt: day(d, 9 + (i % 10)).toISOString() }));

describe('daily goal and streak (spec §3.7)', () => {
  it('counts today towards the goal', () => {
    const s = computeStreak(answers(5, 7), 20, day(5, 20));
    expect(s.today).toBe(7);
    expect(s.goalMetToday).toBe(false);
    expect(s.current).toBe(0);
  });

  it('counts consecutive days with the goal met', () => {
    const list = [...answers(5, 20), ...answers(6, 25), ...answers(7, 20)];
    const s = computeStreak(list, 20, day(7, 20));
    expect(s.current).toBe(3);
    expect(s.best).toBe(3);
    expect(s.goalMetToday).toBe(true);
  });

  it('keeps the streak while today is not over', () => {
    const s = computeStreak([...answers(5, 20), ...answers(6, 20)], 20, day(7, 8));
    expect(s.current).toBe(2);
  });

  it('one missed day a week uses a freeze; a second resets the streak', () => {
    // Mon, Tue met; Wed missed (freeze); Thu met; Fri missed (no freeze left); Sat met.
    const list = [...answers(5, 20), ...answers(6, 20), ...answers(8, 20), ...answers(10, 20)];
    const s = computeStreak(list, 20, day(10, 20));
    expect(s.days.get('2026-10-07')).toBe('freeze');
    expect(s.days.get('2026-10-09')).toBe('missed');
    expect(s.current).toBe(1);
    expect(s.best).toBe(3);
    expect(s.freezeLeft).toBe(false);
  });

  it('a new week brings a new freeze', () => {
    // Sun 11th met, Mon 12th missed → freeze from the new week.
    const list = [...answers(10, 20), ...answers(11, 20), ...answers(13, 20)];
    const s = computeStreak(list, 20, day(13, 20));
    expect(s.days.get('2026-10-12')).toBe('freeze');
    expect(s.current).toBe(3);
  });

  it('days under the goal do not count', () => {
    const s = computeStreak([...answers(5, 19), ...answers(6, 19)], 20, day(6, 20));
    expect(s.current).toBe(0);
    expect(s.best).toBe(0);
  });
});
