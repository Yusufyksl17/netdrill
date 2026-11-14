import { createRng, hashString, type Rng } from '../content/prng';
import { RELEARN_MAX, SESSION_MAX_REPEATS, SESSION_REPEAT_GAP } from '../srs/config';

/**
 * Topic practice sessions (spec §3.6): which questions to ask, in what order, and the
 * relearning step for wrong answers. Pure: no React, no storage.
 */

export interface SessionCandidate {
  id: string;
  type: string;
  level: number;
  atoms: string[];
  /** How often the learner has answered this template before. */
  seen: number;
  /** Days overdue when the FSRS card is due today (0 = due today); undefined when not due. */
  due?: number;
  /** False when every variant looks the same (no parameters): such a template is not repeated. */
  varies?: boolean;
  /** Atoms typed on the way to the answer (`router ospf 1`), taught before it (D-QA-08). */
  needs?: string[];
  /** Answered right at least once: counts as solved on the topic page. */
  solved?: boolean;
}

export interface SessionItem {
  questionId: string;
  /** Variant counter: the same template shows new values each time (spec §4.5). */
  variant: number;
  /** Re-asked after a wrong answer in this session (spec §3.6). */
  relearn?: boolean;
  /** How many times this item has been re-asked so far. */
  tries?: number;
}

export interface BuildOptions {
  length: number;
  seed: number;
  /** Only questions that exercise this atom (Library "Practise this command"). */
  atom?: string;
  /** Only these question types (the Commands and Quiz activities). */
  types?: readonly string[];
}

function shuffle<T>(items: T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * Reorder so no question type appears more than twice in a row (spec §3.6 "mix question
 * types"), keeping the order otherwise. Gives up gracefully when one type dominates.
 */
export function mixTypes<T extends { type: string }>(items: T[]): T[] {
  const rest = [...items];
  const out: T[] = [];
  while (rest.length > 0) {
    const a = out.at(-1)?.type;
    const b = out.at(-2)?.type;
    const blocked = a !== undefined && a === b ? a : undefined;
    const i = rest.findIndex((x) => x.type !== blocked);
    out.push(rest.splice(i === -1 ? 0 : i, 1)[0]!);
  }
  return out;
}

/**
 * Keep copies of a template apart: at least `gap` other questions between two copies (fewer
 * when the session has fewer other templates). Each step takes the first item that fits at the
 * end; when none does, the next item goes as late as it fits earlier, or is dropped.
 */
export function spreadRepeats<T extends { id: string }>(items: T[], gap: number): T[] {
  const space = Math.min(gap, new Set(items.map((x) => x.id)).size - 1);
  const rest = [...items];
  const out: T[] = [];
  while (rest.length > 0) {
    const recent = out.slice(out.length - space).map((x) => x.id);
    const fit = space > 0 ? rest.findIndex((x) => !recent.includes(x.id)) : 0;
    if (fit >= 0) {
      out.push(rest.splice(fit, 1)[0]!);
      continue;
    }
    const item = rest.shift()!;
    const near = (at: number) =>
      out.slice(Math.max(0, at - space), at + space).some((o) => o.id === item.id);
    let at = out.length;
    while (at >= 0 && near(at)) at--;
    if (at >= 0) out.splice(at, 0, item);
  }
  return out;
}

/**
 * Teach before use (D-QA-08): when a question needs a command on the way to its answer and a
 * later question in the session practises that command, the later one moves up to just before
 * it. Moving a template's first copy earlier only widens the gap to its other copies.
 */
export function teachFirst<T extends { atoms: string[]; needs?: string[] }>(items: T[]): T[] {
  const out = [...items];
  const moved = new Set<T>(); // Each question moves once, so circular needs cannot loop.
  for (let i = 0; i < out.length; i++) {
    for (const atom of out[i]!.needs ?? []) {
      if (out.slice(0, i).some((x) => x.atoms.includes(atom))) continue;
      const j = out.findIndex((x, k) => k > i && !moved.has(x) && x.atoms.includes(atom));
      if (j === -1) continue;
      moved.add(out[j]!);
      out.splice(i, 0, out.splice(j, 1)[0]!);
      i--; // Look at the moved question's own needs too.
      break;
    }
  }
  return out;
}

/**
 * Pick the questions of a topic session (spec §3.6 Topic Practice): due cards first (most
 * overdue first), then the least-seen templates. The question types take turns so a session
 * mixes choosing, building and typing. Within the session easier levels come first. When the
 * topic has fewer templates than the session length, templates with parameters repeat with new
 * values; the others are asked once. A template is asked at most SESSION_MAX_REPEATS times, never
 * close to itself (D-QA-07), so a small pool gives a shorter session. A question that practises a
 * command comes before the questions that need it on the way to their answer (D-QA-08).
 * While an activity still has unsolved questions, a session asks only those, each once, so the
 * counter matches "N left" on the topic page (D-QA-11); once all are solved it reviews them all.
 */
export function buildSession(candidates: SessionCandidate[], opts: BuildOptions): SessionItem[] {
  const rng = createRng(opts.seed);
  const all = candidates.filter(
    (c) =>
      (!opts.atom || c.atoms.includes(opts.atom)) && (!opts.types || opts.types.includes(c.type)),
  );
  const unsolved = opts.atom ? [] : all.filter((c) => c.solved === false);
  const pool = unsolved.length > 0 ? unsolved : all;
  const maxRounds = unsolved.length > 0 ? 1 : SESSION_MAX_REPEATS;
  if (pool.length === 0 || opts.length <= 0) return [];

  const picked: (SessionCandidate & { round: number })[] = [];
  for (let round = 0; picked.length < opts.length && round < maxRounds; round++) {
    // Repeat rounds only use templates that show new values; an identical question is no practice.
    const roundPool = round === 0 ? pool : pool.filter((c) => c.varies !== false);
    if (roundPool.length === 0) break;
    const byType = new Map<string, SessionCandidate[]>();
    for (const c of shuffle(roundPool, rng)) byType.set(c.type, [...(byType.get(c.type) ?? []), c]);
    const queues = shuffle([...byType.values()], rng).map((list) =>
      list
        .map((c) => ({ c, score: (c.due !== undefined ? -1000 - c.due : 0) + c.seen + rng.next() }))
        .sort((x, y) => x.score - y.score)
        .map(({ c }) => c),
    );
    // Round robin over the types until this round has used every template once.
    for (let i = 0; picked.length < opts.length && queues.some((q) => q.length > 0); i++) {
      const next = queues[i % queues.length]!.shift();
      if (next) picked.push({ ...next, round });
    }
  }
  const ordered = [...picked].sort((x, y) => x.round - y.round || x.level - y.level);
  return teachFirst(spreadRepeats(mixTypes(ordered), SESSION_REPEAT_GAP)).map((c) => ({
    questionId: c.id,
    variant: (hashString(`${opts.seed}:${c.id}`) % 10_000) + c.seen + c.round,
  }));
}

/**
 * Relearning step: a wrong item comes back at the end of the session, with new values (Joseph,
 * 2026-10-23: one rule the learner can count on, instead of spec §3.6's "3–5 items later").
 * Wrong again, it comes back again, up to RELEARN_MAX times.
 */
export function requeue(queue: SessionItem[], index: number): SessionItem[] {
  const item = queue[index];
  if (!item || (item.tries ?? 0) >= RELEARN_MAX) return queue;
  return [
    ...queue,
    {
      questionId: item.questionId,
      variant: item.variant + 1,
      relearn: true,
      tries: (item.tries ?? 0) + 1,
    },
  ];
}

export interface ReviewCandidate {
  id: string;
  type: string;
  topicId: string;
  /** Topic order in the course (spec §3.6: new items in topic order). */
  topicOrder: number;
  level: number;
  /** Days overdue when due today (0 = due today); undefined when not due. */
  due?: number;
  /** Never answered. */
  isNew: boolean;
  /** Mastery ladder gate passed (spec §3.3). */
  unlocked: boolean;
}

export interface ReviewOptions {
  length: number;
  seed: number;
  /** New items still allowed today. */
  newLimit: number;
}

/**
 * Interleave (spec §3.6): no more than 2 items in a row from the same topic, and no question
 * type three times in a row, keeping the priority order otherwise. Relaxes the type rule, then
 * the topic rule, when nothing else is left.
 */
export function interleave<T extends { topicId: string; type: string }>(items: T[]): T[] {
  const rest = [...items];
  const out: T[] = [];
  const third = (key: (t: T) => string): string | undefined => {
    const a = out.at(-1);
    const b = out.at(-2);
    return a && b && key(a) === key(b) ? key(a) : undefined;
  };
  while (rest.length > 0) {
    const topic = third((t) => t.topicId);
    const type = third((t) => t.type);
    let i = rest.findIndex((x) => x.topicId !== topic && x.type !== type);
    if (i === -1) i = rest.findIndex((x) => x.topicId !== topic);
    if (i === -1) i = 0;
    out.push(rest.splice(i, 1)[0]!);
  }
  return out;
}

/**
 * Daily Review (spec §3.6): due cards across topics, most overdue first; then new items up to
 * the day's limit, in topic order and level order, only where the ladder gate is open; then
 * interleaved.
 */
export function buildReview(candidates: ReviewCandidate[], opts: ReviewOptions): SessionItem[] {
  const rng = createRng(opts.seed);
  const due = shuffle(
    candidates.filter((c) => c.due !== undefined),
    rng,
  ).sort((a, b) => b.due! - a.due!);
  const fresh = shuffle(
    candidates.filter((c) => c.isNew && c.unlocked && c.due === undefined),
    rng,
  ).sort((a, b) => a.topicOrder - b.topicOrder || a.level - b.level);
  const picked = [...due.slice(0, opts.length)];
  picked.push(...fresh.slice(0, Math.max(0, Math.min(opts.newLimit, opts.length - picked.length))));
  return interleave(picked).map((c) => ({
    questionId: c.id,
    variant: hashString(`${opts.seed}:${c.id}`) % 10_000,
  }));
}

/** Mistakes queue: the given templates (latest answer wrong), interleaved, up to `length`. */
export function buildMistakes(
  candidates: { id: string; type: string; topicId: string }[],
  opts: { length: number; seed: number },
): SessionItem[] {
  return interleave(candidates.slice(0, opts.length)).map((c) => ({
    questionId: c.id,
    variant: hashString(`${opts.seed}:${c.id}`) % 10_000,
  }));
}

/** A scenario set: its steps in the given order, each with its own variant. */
export function buildScenario(steps: readonly string[], seed: number): SessionItem[] {
  return steps.map((id) => ({ questionId: id, variant: hashString(`${seed}:${id}`) % 10_000 }));
}

export interface ExamCandidate {
  id: string;
  type: string;
  topicId: string;
}

/**
 * Exam mode (spec §7.2): a mixed set across topics. Topics take turns so every topic in scope
 * is asked before one is asked twice; then interleaved like Daily Review.
 */
export function buildExam(
  candidates: ExamCandidate[],
  opts: { length: number; seed: number },
): SessionItem[] {
  const rng = createRng(opts.seed);
  const byTopic = new Map<string, ExamCandidate[]>();
  for (const c of shuffle(candidates, rng)) {
    byTopic.set(c.topicId, [...(byTopic.get(c.topicId) ?? []), c]);
  }
  const queues = shuffle([...byTopic.values()], rng);
  const picked: ExamCandidate[] = [];
  for (let i = 0; picked.length < opts.length && queues.some((q) => q.length > 0); i++) {
    const next = queues[i % queues.length]!.shift();
    if (next) picked.push(next);
  }
  return interleave(shuffle(picked, rng)).map((c) => ({
    questionId: c.id,
    variant: hashString(`${opts.seed}:${c.id}`) % 10_000,
  }));
}
