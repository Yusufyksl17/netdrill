import { localDate } from '../stats/stats';
import {
  ANSWER_MODE_WEIGHT,
  LEVELS,
  MASTERED_LEVEL,
  PASS_POINTS,
  PASS_RETRIEVABILITY,
  type AnswerMode,
  type Level,
} from './config';
import type { Rating } from './rating';
import { retrievability, makeScheduler, type Card, type SchedulerOptions } from './scheduler';

/**
 * The mastery ladder (spec §3.2, §3.3, §6.3), computed from the attempt log and the FSRS cards.
 * Every number keeps the parts it is made of, so the UI can show why it is what it is.
 */

export interface MasteryAttempt {
  questionId: string;
  answeredAt: string;
  outcome: 'correct' | 'partial' | 'incorrect';
  rating: Rating;
  answerMode: AnswerMode;
}

export interface MasteryQuestion {
  id: string;
  level: Level;
  atoms: string[];
}

export interface LevelProgress {
  level: Level;
  /** Question templates at this level that practise the atom. */
  questions: number;
  /** Correct answers without hint, `?`, Tab, "I guessed" or a second try. */
  unassistedCorrect: number;
  /** Days with an unassisted correct answer; each counts its best answer mode's weight. */
  days: { date: string; mode: AnswerMode; weight: number }[];
  /** Sum of the day weights; the level needs `PASS_POINTS`. */
  points: number;
  /** Best FSRS retrievability now among this level's answered cards (0–1). */
  memory?: number;
  passed: boolean;
  /** Eligible for new items: the level below (if any) has an unassisted correct answer. */
  unlocked: boolean;
}

export interface AtomMastery {
  atomId: string;
  /** Only the levels that have questions for this atom, lowest first. */
  levels: LevelProgress[];
  highestPassed: 0 | Level;
  /** The next level with questions above the highest passed one. */
  next?: LevelProgress;
  /** Share of the next level's points already earned (0–1). */
  partial: number;
  /** `(highestPassed + partial) / 5`, 0–1 (spec §6.3). */
  mastery: number;
  /** Recall (L3) passed: recognition alone never counts as mastered (spec §3.3). */
  mastered: boolean;
  /** Has any attempt. */
  started: boolean;
}

export function isUnassistedCorrect(a: Pick<MasteryAttempt, 'outcome' | 'rating'>): boolean {
  return a.outcome === 'correct' && a.rating >= 3;
}

export interface MasteryOptions extends SchedulerOptions {
  now?: Date;
}

/** Mastery of every atom that has questions. */
export function computeMastery(
  questions: readonly MasteryQuestion[],
  attempts: readonly MasteryAttempt[],
  cards: ReadonlyMap<string, Card>,
  opts: MasteryOptions = {},
): Map<string, AtomMastery> {
  const now = opts.now ?? new Date();
  const f = makeScheduler(opts);
  const byQuestion = new Map<string, MasteryAttempt[]>();
  for (const a of attempts) {
    const list = byQuestion.get(a.questionId);
    if (list) list.push(a);
    else byQuestion.set(a.questionId, [a]);
  }
  const memoryOf = new Map<string, number>();
  for (const [id, card] of cards) memoryOf.set(id, retrievability(card, now, f));

  // atom → level → questions
  const ladder = new Map<string, Map<Level, MasteryQuestion[]>>();
  for (const q of questions) {
    for (const atom of q.atoms) {
      const levels = ladder.get(atom) ?? new Map<Level, MasteryQuestion[]>();
      levels.set(q.level, [...(levels.get(q.level) ?? []), q]);
      ladder.set(atom, levels);
    }
  }

  const out = new Map<string, AtomMastery>();
  for (const [atomId, levelMap] of ladder) {
    const levels: LevelProgress[] = [];
    let started = false;
    for (const level of LEVELS) {
      const qs = levelMap.get(level);
      if (!qs) continue;
      const list = qs.flatMap((q) => byQuestion.get(q.id) ?? []);
      if (list.length > 0) started = true;
      const good = list.filter(isUnassistedCorrect);
      const bestPerDay = new Map<string, { mode: AnswerMode; weight: number }>();
      for (const a of good) {
        const date = localDate(new Date(a.answeredAt));
        const weight = ANSWER_MODE_WEIGHT[a.answerMode];
        if ((bestPerDay.get(date)?.weight ?? -1) < weight) {
          bestPerDay.set(date, { mode: a.answerMode, weight });
        }
      }
      const days = [...bestPerDay]
        .map(([date, v]) => ({ date, ...v }))
        .sort((x, y) => x.date.localeCompare(y.date));
      const points = Math.round(days.reduce((s, d) => s + d.weight, 0) * 100) / 100;
      const memories = qs
        .filter((q) => cards.has(q.id))
        .map((q) => memoryOf.get(q.id) ?? 0)
        .filter((m) => m > 0);
      const memory = memories.length > 0 ? Math.max(...memories) : undefined;
      const below = levels.at(-1);
      levels.push({
        level,
        questions: qs.length,
        unassistedCorrect: good.length,
        days,
        points,
        memory,
        passed: points >= PASS_POINTS && (memory ?? 0) >= PASS_RETRIEVABILITY,
        unlocked: !below || below.unassistedCorrect > 0,
      });
    }
    const passed = levels.filter((l) => l.passed);
    const highestPassed = (passed.at(-1)?.level ?? 0) as 0 | Level;
    const next = levels.find((l) => l.level > highestPassed);
    // A level with enough points but faded memory stays just short of passed.
    const partial = next ? Math.min(next.points / PASS_POINTS, 0.95) : 0;
    out.set(atomId, {
      atomId,
      levels,
      highestPassed,
      next,
      partial,
      mastery: Math.min(1, (highestPassed + partial) / LEVELS.length),
      mastered: highestPassed >= MASTERED_LEVEL,
      started,
    });
  }
  return out;
}

/** Topic mastery: the mean of its atoms' mastery (spec §6.3). */
export function topicMastery(atoms: readonly (AtomMastery | undefined)[]): number {
  const list = atoms.filter((a) => a !== undefined);
  if (list.length === 0) return 0;
  return list.reduce((s, a) => s + a.mastery, 0) / list.length;
}

/**
 * Mastery ladder gate (spec §3.3): a question is open for new practice once, for each of its
 * atoms, the level below has an unassisted correct answer.
 */
export function isUnlocked(q: MasteryQuestion, mastery: ReadonlyMap<string, AtomMastery>): boolean {
  return q.atoms.every((atom) => {
    const m = mastery.get(atom);
    return m?.levels.find((l) => l.level === q.level)?.unlocked ?? true;
  });
}
