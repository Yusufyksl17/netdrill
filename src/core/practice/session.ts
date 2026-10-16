import { createRng, hashString, type Rng } from '../content/prng';
import { RELEARN_GAP } from '../srs/config';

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
}

export interface SessionItem {
  questionId: string;
  /** Variant counter: the same template shows new values each time (spec §4.5). */
  variant: number;
  /** Re-asked after a wrong answer in this session (spec §3.6). */
  relearn?: boolean;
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
 * Pick the questions of a session. Without a scheduler yet (Phase 4), the least-seen templates
 * of each question type come first, and the types take turns so every session mixes choosing,
 * building and typing. Within the session easier levels come first. When the topic has fewer
 * templates than the session length, templates repeat with new values.
 */
export function buildSession(candidates: SessionCandidate[], opts: BuildOptions): SessionItem[] {
  const rng = createRng(opts.seed);
  const pool = candidates.filter(
    (c) =>
      (!opts.atom || c.atoms.includes(opts.atom)) && (!opts.types || opts.types.includes(c.type)),
  );
  if (pool.length === 0 || opts.length <= 0) return [];

  const picked: (SessionCandidate & { round: number })[] = [];
  for (let round = 0; picked.length < opts.length; round++) {
    const byType = new Map<string, SessionCandidate[]>();
    for (const c of shuffle(pool, rng)) byType.set(c.type, [...(byType.get(c.type) ?? []), c]);
    const queues = shuffle([...byType.values()], rng).map((list) =>
      list
        .map((c) => ({ c, score: c.seen + rng.next() }))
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
  return mixTypes(ordered).map((c) => ({
    questionId: c.id,
    variant: (hashString(`${opts.seed}:${c.id}`) % 10_000) + c.seen + c.round,
  }));
}

/**
 * Relearning step (spec §3.6): put a wrong item back 3–5 places later, with new values.
 * Items already re-asked once are not re-asked again.
 */
export function requeue(queue: SessionItem[], index: number, seed: number): SessionItem[] {
  const item = queue[index];
  if (!item || item.relearn) return queue;
  const rng = createRng(hashString(`${seed}:relearn:${index}`));
  const at = Math.min(queue.length, index + 1 + rng.int(RELEARN_GAP.min, RELEARN_GAP.max));
  const copy: SessionItem = {
    questionId: item.questionId,
    variant: item.variant + 1,
    relearn: true,
  };
  return [...queue.slice(0, at), copy, ...queue.slice(at)];
}
