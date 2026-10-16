import type { AnswerMode } from '../srs/config';

/**
 * Basic statistics from the attempt log (spec §9 Phase 3: "basic stats"). Phase 4 adds mastery.
 */

export interface AttemptLike {
  questionId: string;
  answeredAt: string;
  outcome: 'correct' | 'partial' | 'incorrect';
  answerMode: AnswerMode;
}

export interface Tally {
  answered: number;
  correct: number;
  /** 0–1, or undefined when nothing was answered. */
  accuracy?: number;
}

export interface BasicStats {
  total: Tally;
  today: Tally;
  byTopic: Record<string, Tally>;
  byMode: Partial<Record<AnswerMode, Tally>>;
  /** Answers per day, oldest first, ending today (local time). */
  last7Days: { date: string; answered: number }[];
  /** Atoms with the lowest accuracy (at least 2 answers), worst first. */
  weakestAtoms: { atom: string; tally: Tally }[];
}

function tally(list: AttemptLike[]): Tally {
  const correct = list.filter((a) => a.outcome === 'correct').length;
  return {
    answered: list.length,
    correct,
    accuracy: list.length > 0 ? correct / list.length : undefined,
  };
}

/** Local calendar date `YYYY-MM-DD`. */
export function localDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function topicOfQuestion(questionId: string): string {
  return questionId.split('.')[0] ?? questionId;
}

function groupBy<T>(items: T[], key: (t: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}

export function basicStats(
  attempts: AttemptLike[],
  atomsOf: (questionId: string) => string[],
  now: Date = new Date(),
): BasicStats {
  const today = localDate(now);
  const dayOf = (a: AttemptLike) => localDate(new Date(a.answeredAt));

  const byTopic = Object.fromEntries(
    [...groupBy(attempts, (a) => topicOfQuestion(a.questionId))].map(([k, v]) => [k, tally(v)]),
  );
  const byMode = Object.fromEntries(
    [...groupBy(attempts, (a) => a.answerMode)].map(([k, v]) => [k, tally(v)]),
  ) as BasicStats['byMode'];

  const perDay = groupBy(attempts, dayOf);
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (6 - i));
    const date = localDate(d);
    return { date, answered: perDay.get(date)?.length ?? 0 };
  });

  const byAtom = new Map<string, AttemptLike[]>();
  for (const a of attempts) {
    for (const atom of atomsOf(a.questionId)) {
      const list = byAtom.get(atom);
      if (list) list.push(a);
      else byAtom.set(atom, [a]);
    }
  }
  const weakestAtoms = [...byAtom]
    .map(([atom, list]) => ({ atom, tally: tally(list) }))
    .filter((x) => x.tally.answered >= 2 && (x.tally.accuracy ?? 1) < 1)
    .sort((x, y) => x.tally.accuracy! - y.tally.accuracy! || y.tally.answered - x.tally.answered)
    .slice(0, 5);

  return {
    total: tally(attempts),
    today: tally(perDay.get(today) ?? []),
    byTopic,
    byMode,
    last7Days,
    weakestAtoms,
  };
}

/** Question templates answered correctly at least once: the progress shown on topic rings. */
export function solvedQuestions(attempts: AttemptLike[]): Set<string> {
  return new Set(attempts.filter((a) => a.outcome === 'correct').map((a) => a.questionId));
}
