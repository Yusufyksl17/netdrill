import { describe, expect, it } from 'vitest';
import type { AnswerMode } from '@/core/srs/config';
import {
  computeMastery,
  isUnlocked,
  topicMastery,
  type MasteryAttempt,
  type MasteryQuestion,
} from '@/core/srs/mastery';
import type { Rating } from '@/core/srs/rating';
import { deriveCards } from '@/core/srs/scheduler';

const at = (d: number, h = 10) => new Date(2026, 9, d, h);
const questions: MasteryQuestion[] = [
  { id: 'mcq', level: 1, atoms: ['vlan'] },
  { id: 'fill', level: 2, atoms: ['vlan'] },
  { id: 'type', level: 3, atoms: ['vlan'] },
  { id: 'type-name', level: 3, atoms: ['vlan', 'name'] },
];

function attempt(
  questionId: string,
  day: number,
  answerMode: AnswerMode,
  outcome: MasteryAttempt['outcome'] = 'correct',
  rating: Rating = outcome === 'correct' ? 3 : 1,
): MasteryAttempt {
  return { questionId, answeredAt: at(day).toISOString(), outcome, rating, answerMode };
}

function mastery(attempts: MasteryAttempt[], now: Date) {
  return computeMastery(questions, attempts, deriveCards(attempts), { now });
}

describe('mastery ladder (spec §3.3, §6.3)', () => {
  it('lists only the levels that have questions for the atom', () => {
    const m = mastery([], at(1));
    expect(m.get('vlan')!.levels.map((l) => l.level)).toEqual([1, 2, 3]);
    expect(m.get('name')!.levels.map((l) => l.level)).toEqual([3]);
    expect(m.get('vlan')!.mastery).toBe(0);
    expect(m.get('vlan')!.started).toBe(false);
  });

  it('passes Recall with typed answers on two different days', () => {
    const list = [attempt('type', 1, 'typed'), attempt('type', 4, 'typed')];
    const m = mastery(list, at(4, 12)).get('vlan')!;
    const l3 = m.levels.find((l) => l.level === 3)!;
    expect(l3.points).toBe(2);
    expect(l3.passed).toBe(true);
    expect(m.highestPassed).toBe(3);
    expect(m.mastered).toBe(true);
    expect(m.mastery).toBeCloseTo(3 / 5);
  });

  it('two correct answers on the same day count once', () => {
    const list = [attempt('type', 1, 'typed'), attempt('type', 1, 'typed')];
    const l3 = mastery(list, at(1, 12))
      .get('vlan')!
      .levels.find((l) => l.level === 3)!;
    expect(l3.days).toHaveLength(1);
    expect(l3.points).toBe(1);
    expect(l3.passed).toBe(false);
  });

  it('weights answer modes: choice needs more days than typing', () => {
    const list = [attempt('mcq', 1, 'choice'), attempt('mcq', 3, 'choice')];
    const m = mastery(list, at(3, 12)).get('vlan')!;
    const l1 = m.levels[0]!;
    expect(l1.points).toBeCloseTo(0.8);
    expect(l1.passed).toBe(false);
    expect(m.partial).toBeCloseTo(0.4);
    expect(m.mastery).toBeCloseTo(0.4 / 5);
  });

  it('assisted, partial and wrong answers earn no points', () => {
    const list = [
      attempt('type', 1, 'typed', 'correct', 2),
      attempt('type', 2, 'typed', 'partial', 2),
      attempt('type', 3, 'typed', 'incorrect'),
    ];
    const l3 = mastery(list, at(3, 12))
      .get('vlan')!
      .levels.find((l) => l.level === 3)!;
    expect(l3.points).toBe(0);
    expect(l3.unassistedCorrect).toBe(0);
  });

  it('a level with enough points but faded memory is not passed', () => {
    const list = [attempt('type-name', 1, 'typed'), attempt('type-name', 2, 'typed')];
    const m = mastery(list, new Date(2027, 5, 1)).get('name')!;
    const l3 = m.levels[0]!;
    expect(l3.points).toBe(2);
    expect(l3.memory).toBeLessThan(0.8);
    expect(l3.passed).toBe(false);
    expect(m.partial).toBe(0.95);
  });

  it('gates: a level opens after one unassisted correct answer at the level below', () => {
    let m = mastery([], at(1));
    expect(m.get('vlan')!.levels.map((l) => l.unlocked)).toEqual([true, false, false]);
    expect(isUnlocked(questions[0]!, m)).toBe(true);
    expect(isUnlocked(questions[1]!, m)).toBe(false);
    m = mastery([attempt('mcq', 1, 'choice')], at(1, 12));
    expect(isUnlocked(questions[1]!, m)).toBe(true);
    expect(isUnlocked(questions[2]!, m)).toBe(false);
    m = mastery([attempt('mcq', 1, 'choice'), attempt('fill', 1, 'ordered')], at(1, 12));
    // type-name also needs "name", whose lowest level is L3: open.
    expect(isUnlocked(questions[3]!, m)).toBe(true);
  });

  it('topic mastery is the mean of its atoms', () => {
    const list = [attempt('type', 1, 'typed'), attempt('type', 4, 'typed')];
    const m = mastery(list, at(4, 12));
    expect(topicMastery([m.get('vlan'), m.get('name')])).toBeCloseTo((0.6 + 0) / 2);
    expect(topicMastery([])).toBe(0);
  });
});
