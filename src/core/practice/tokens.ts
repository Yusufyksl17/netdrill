import { createRng, type Rng } from '../content/prng';

/**
 * Token builder (spec §4.4 type-command, phone option b): the words of the canonical answer
 * plus 3–6 distractor words, shuffled. Every chip is one word; a line break is its own chip.
 */

export const NEWLINE = '↵';

export interface Chip {
  id: string;
  text: string;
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
 * @param lines canonical answer lines (one variant, values filled in)
 * @param pool words from other answers of the same topic, used as distractors
 */
export function buildChips(lines: string[], pool: string[], seed: number): Chip[] {
  const rng = createRng(seed);
  const words = lines.flatMap((l, i) => [
    ...l.trim().split(/\s+/),
    ...(i < lines.length - 1 ? [NEWLINE] : []),
  ]);
  const own = new Set(words.map((w) => w.toLowerCase()));
  const candidates = shuffle(
    [...new Set(pool.map((w) => w.trim()).filter((w) => w !== '' && !own.has(w.toLowerCase())))],
    rng,
  );
  const count = Math.min(candidates.length, Math.max(3, Math.min(6, words.length)));
  const distractors = candidates.slice(0, count);
  return shuffle([...words, ...distractors], rng).map((text, i) => ({ id: `c${i}`, text }));
}

/** The answer text built from the chosen chips. */
export function chipsToInput(chosen: Chip[]): string {
  return chosen
    .map((c) => c.text)
    .join(' ')
    .replace(new RegExp(`\\s*${NEWLINE}\\s*`, 'g'), '\n')
    .trim();
}
