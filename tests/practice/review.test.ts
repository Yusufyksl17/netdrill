import { describe, expect, it } from 'vitest';
import {
  buildMistakes,
  buildReview,
  buildSession,
  interleave,
  type ReviewCandidate,
} from '@/core/practice/session';
import { learningState, newItems } from '@/data/learning';
import type { Attempt } from '@/data/db';
import { practiceContent } from '@/data/practice';

const rc = (
  id: string,
  topicId: string,
  extra: Partial<ReviewCandidate> = {},
): ReviewCandidate => ({
  id,
  type: 'mcq',
  topicId,
  topicOrder: topicId === 'a' ? 1 : topicId === 'b' ? 2 : 3,
  level: 1,
  isNew: false,
  unlocked: true,
  ...extra,
});

describe('Daily Review builder (spec §3.6)', () => {
  it('due items first, most overdue first, then new ones up to the limit', () => {
    const items = buildReview(
      [
        rc('d0', 'a', { due: 0 }),
        rc('d5', 'b', { due: 5 }),
        rc('n1', 'a', { isNew: true, level: 2 }),
        rc('n2', 'a', { isNew: true, level: 1 }),
        rc('n3', 'b', { isNew: true }),
        rc('locked', 'a', { isNew: true, unlocked: false }),
      ],
      { length: 15, seed: 1, newLimit: 2 },
    );
    const ids = items.map((i) => i.questionId);
    expect(ids).toHaveLength(4);
    expect(ids.slice(0, 2)).toEqual(['d5', 'd0']);
    // New items in topic order, then level order.
    expect(ids.slice(2).sort()).toEqual(['n1', 'n2']);
    expect(ids).not.toContain('locked');
  });

  it('respects the session length', () => {
    const many = Array.from({ length: 30 }, (_, i) => rc(`d${i}`, i % 2 ? 'a' : 'b', { due: i }));
    expect(buildReview(many, { length: 15, seed: 2, newLimit: 15 })).toHaveLength(15);
  });

  it('is empty when nothing is due and no new items are allowed', () => {
    expect(
      buildReview([rc('n', 'a', { isNew: true })], { length: 15, seed: 1, newLimit: 0 }),
    ).toEqual([]);
  });

  it('interleaves: never three in a row from one topic while others are left', () => {
    const list = [
      ...['1', '2', '3', '4'].map((i) => ({ topicId: 'a', type: `t${i}` })),
      ...['5', '6'].map((i) => ({ topicId: 'b', type: `t${i}` })),
    ];
    const out = interleave(list);
    for (let i = 2; i < out.length - 1; i++) {
      const same =
        out[i]!.topicId === out[i - 1]!.topicId && out[i]!.topicId === out[i - 2]!.topicId;
      expect(same).toBe(false);
    }
  });

  it('builds the Mistakes queue from the given templates', () => {
    const items = buildMistakes(
      [
        { id: 'x', type: 'mcq', topicId: 'a' },
        { id: 'y', type: 'mcq', topicId: 'a' },
      ],
      { length: 15, seed: 1 },
    );
    expect(items.map((i) => i.questionId).sort()).toEqual(['x', 'y']);
  });

  it('topic sessions put due items first', () => {
    const items = buildSession(
      [
        { id: 'fresh', type: 'mcq', level: 1, atoms: ['x'], seen: 0 },
        { id: 'due', type: 'mcq', level: 1, atoms: ['x'], seen: 4, due: 2 },
      ],
      { length: 1, seed: 3 },
    );
    expect(items[0]!.questionId).toBe('due');
  });
});

describe('learning state with the real content', () => {
  const content = practiceContent();
  const settings = { dailyGoal: 20, newPerDay: 15, examDate: '', studiedTopics: [] };
  const q = [...content.questions.values()].find((x) => x.type === 'type-command')!;
  const make = (answeredAt: Date, outcome: Attempt['outcome'], rating: Attempt['rating']) =>
    ({
      id: crypto.randomUUID(),
      questionId: q.id,
      questionRev: q.rev,
      answeredAt: answeredAt.toISOString(),
      outcome,
      rating,
      answerMode: 'typed',
      hintsUsed: 0,
      guessed: false,
      synced: 0,
    }) satisfies Attempt;

  it('a fresh learner gets new items from the first topic, up to the daily limit', () => {
    const s = learningState(content, [], settings, new Date(2026, 9, 1));
    expect(s.activeTopics).toEqual(['cli-basics']);
    expect(s.due).toHaveLength(0);
    expect(s.newLeft).toBe(15);
    expect(s.newAvailable.length).toBeGreaterThan(0);
    expect(s.newAvailable.every((x) => x.topicId === 'cli-basics')).toBe(true);
    // The ladder gate holds back higher levels at first.
    expect(s.newAvailable.some((x) => x.level === 1)).toBe(true);
  });

  it('a question answered today is due on a following day (spec §9 P4 "Done when")', () => {
    const answered = make(new Date(2026, 9, 1, 21), 'incorrect', 1);
    const today = learningState(content, [answered], settings, new Date(2026, 9, 1, 22));
    expect(today.due.map((x) => x.id)).not.toContain(q.id);
    expect(today.mistakes.map((x) => x.id)).toEqual([q.id]);
    expect(today.newToday).toBe(1);
    expect(today.newLeft).toBe(14);
    const tomorrow = learningState(content, [answered], settings, new Date(2026, 9, 2, 8));
    expect(tomorrow.due.map((x) => x.id)).toEqual([q.id]);
    expect(tomorrow.newLeft).toBe(15);
  });

  it('a correct answer leaves the Mistakes queue', () => {
    const list = [
      make(new Date(2026, 9, 1, 9), 'incorrect', 1),
      make(new Date(2026, 9, 1, 10), 'correct', 3),
    ];
    const s = learningState(content, list, settings, new Date(2026, 9, 1, 11));
    expect(s.mistakes).toHaveLength(0);
  });

  it('Commands only skips the ladder gate, so typing is offered from the start', () => {
    const s = learningState(content, [], settings, new Date(2026, 9, 1));
    const typing = newItems(s, ['type-command']);
    expect(typing.length).toBeGreaterThan(0);
    expect(typing.every((x) => x.type === 'type-command')).toBe(true);
  });

  it('studied topics bring in their new items', () => {
    const s = learningState(
      content,
      [],
      { ...settings, studiedTopics: ['vlans', 'trunking'] },
      new Date(2026, 9, 1),
    );
    expect(s.activeTopics).toEqual(['vlans', 'trunking']);
  });
});
