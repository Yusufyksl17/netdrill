import { describe, expect, it } from 'vitest';
import { visibleAttempts } from '@/core/stats/resets';
import { learningState } from '@/data/learning';
import { practiceContent } from '@/data/practice';
import type { Attempt } from '@/data/db';

function answer(questionId: string, answeredAt: string): Attempt {
  return {
    id: crypto.randomUUID(),
    questionId,
    questionRev: 1,
    answeredAt,
    outcome: 'correct',
    rating: 3,
    answerMode: 'typed',
    hintsUsed: 0,
    guessed: false,
    synced: 1,
  };
}

describe('Start over (D-UX-11)', () => {
  const topicOf = (id: string) => id.split('.')[0];

  it('hides answers from before the reset, in that topic only', () => {
    const list = [
      answer('nat.a', '2027-01-01T09:00:00.000Z'),
      answer('nat.b', '2027-01-01T11:00:00.000Z'),
      answer('vlans.a', '2027-01-01T09:00:00.000Z'),
    ];
    const kept = visibleAttempts(list, topicOf, { nat: '2027-01-01T10:00:00.000Z' });
    expect(kept.map((a) => a.questionId)).toEqual(['nat.b', 'vlans.a']);
    expect(visibleAttempts(list, topicOf, {})).toBe(list);
  });

  it('a second device\u2019s old answers, pulled later, stay hidden', () => {
    // Answered on the PC at 09:00, reset on the phone at 10:00, pulled to the phone at 12:00.
    const pulled = answer('nat.a', '2027-01-01T09:00:00.000Z');
    expect(visibleAttempts([pulled], topicOf, { nat: '2027-01-01T10:00:00.000Z' })).toEqual([]);
  });

  it('clears cards, mastery and mistakes for the topic but keeps the streak', () => {
    const content = practiceContent();
    const nat = (content.byTopic.get('nat') ?? []).slice(0, 2);
    const now = new Date();
    const before = new Date(now.getTime() - 60_000).toISOString();
    const attempts = [
      answer(nat[0]!.id, before),
      { ...answer(nat[1]!.id, before), outcome: 'incorrect' as const, rating: 1 as const },
    ];
    const settings = { dailyGoal: 1, newPerDay: 10, examDate: '', studiedTopics: [] };
    const full = learningState(content, attempts, settings, now);
    expect(full.cards.size).toBe(2);
    expect(full.mistakes).toHaveLength(1);
    const reset = learningState(
      content,
      attempts,
      { ...settings, topicResets: { nat: now.toISOString() } },
      now,
    );
    expect(reset.cards.size).toBe(0);
    expect(reset.mistakes).toHaveLength(0);
    expect(reset.attempts).toHaveLength(0);
    expect(reset.topicMastery('nat')).toBe(0);
    expect(reset.streak.today).toBe(full.streak.today);
  });
});
