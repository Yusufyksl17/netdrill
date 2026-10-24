import { describe, expect, it } from 'vitest';
import { buildExam } from '@/core/practice/session';
import { EXAM } from '@/core/srs/config';
import { examQuestions, practiceContent } from '@/data/practice';

describe('exam mode', () => {
  it('asks every topic once before any topic twice, without repeats', () => {
    const candidates = ['a', 'b', 'c', 'd'].flatMap((t) =>
      Array.from({ length: 10 }, (_, i) => ({ id: `${t}${i}`, type: 'mcq', topicId: t })),
    );
    const items = buildExam(candidates, { length: 6, seed: 7 });
    expect(items).toHaveLength(6);
    expect(new Set(items.map((i) => i.questionId)).size).toBe(6);
    const perTopic = new Map<string, number>();
    for (const i of items)
      perTopic.set(i.questionId[0]!, (perTopic.get(i.questionId[0]!) ?? 0) + 1);
    expect([...perTopic.values()].sort()).toEqual([1, 1, 2, 2]);
  });

  it('is shorter when the pool is small', () => {
    const items = buildExam([{ id: 'x', type: 'mcq', topicId: 't' }], { length: 20, seed: 1 });
    expect(items).toHaveLength(1);
  });

  it('uses quick types only and leaves out extra topics', () => {
    const content = practiceContent();
    const all = examQuestions(content, [], EXAM.types);
    expect(all.length).toBeGreaterThan(EXAM.length);
    expect(all.every((q) => EXAM.types.includes(q.type))).toBe(true);
    expect(all.some((q) => q.topicId === 'rip' || q.topicId === 'eigrp')).toBe(false);
    const vlans = examQuestions(content, ['vlans'], EXAM.types);
    expect(vlans.length).toBeGreaterThan(0);
    expect(vlans.every((q) => q.topicId === 'vlans')).toBe(true);
  });
});
