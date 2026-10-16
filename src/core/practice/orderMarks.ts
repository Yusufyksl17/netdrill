/**
 * Per-line feedback for `order-lines` (Joseph, Phase 3 check): instead of only "Not quite",
 * mark which placed lines are in a right place and which needed lines are missing.
 */

export interface OrderQuestion {
  lines: string[];
  blocks?: number[][];
  blockOrder?: 'strict' | 'any';
}

export interface OrderMarks {
  /** One per placed line: true when it sits where a correct answer has it. */
  placed: boolean[];
  /** One per placed line: the line a correct answer has at that place. */
  expected: (string | undefined)[];
  /** Needed lines the learner did not place. */
  missing: string[];
}

/** Blocks as lists of lines; lines in no block are blocks of their own (as in grade.ts). */
function blocksOf(q: OrderQuestion): string[][] {
  const blocks = (q.blocks ?? []).map((b) => [...b]);
  const covered = new Set(blocks.flat());
  q.lines.forEach((_, i) => {
    if (!covered.has(i)) blocks.push([i]);
  });
  return blocks.sort((a, b) => a[0]! - b[0]!).map((b) => b.map((i) => q.lines[i]!));
}

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((item, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]),
  );
}

/** Every accepted order of the lines (one for strict order; block orders capped for safety). */
function acceptedOrders(q: OrderQuestion): string[][] {
  if ((q.blockOrder ?? 'strict') === 'strict') return [q.lines];
  const blocks = blocksOf(q);
  if (blocks.length > 6) return [q.lines];
  return permutations(blocks).map((p) => p.flat());
}

export function orderMarks(q: OrderQuestion, response: string[]): OrderMarks {
  let best: boolean[] = response.map(() => false);
  let bestOrder = q.lines;
  let bestScore = -1;
  for (const order of acceptedOrders(q)) {
    const marks = response.map((line, i) => order[i] === line);
    const score = marks.filter(Boolean).length;
    if (score > bestScore) {
      best = marks;
      bestOrder = order;
      bestScore = score;
    }
  }
  const missing = q.lines.filter((l) => !response.includes(l));
  return { placed: best, expected: response.map((_, i) => bestOrder[i]), missing };
}
