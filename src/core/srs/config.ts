/**
 * Tunable learning constants (spec §3.3, §6.2, §6.3). Phase 4 adds the FSRS settings here.
 */

export type AnswerMode = 'choice' | 'tokens' | 'typed' | 'ordered' | 'lab';

/**
 * A correct, unassisted typed or ordered answer faster than this is rated Easy (spec §6.2).
 * Choice answers are never Easy.
 */
export const EASY_THRESHOLD_MS: Partial<Record<AnswerMode, number>> = {
  typed: 8_000,
  tokens: 10_000,
  ordered: 12_000,
};

/** Production weighting of each answer mode toward passing a level (spec §6.3). */
export const ANSWER_MODE_WEIGHT: Record<AnswerMode, number> = {
  typed: 1.0,
  lab: 1.0,
  tokens: 0.7,
  ordered: 0.6,
  choice: 0.4,
};

/** Session lengths (spec §3.6). Topic activities use `activity` (D-P3-09). */
export const SESSION_LENGTHS = { quick: 5, activity: 10, standard: 15, long: 30 } as const;

/**
 * Topic activities (Joseph, Phase 3 check): typing commands is its own activity, so someone who
 * wants to type is not sent through choice questions, and the rest are mixed in Quiz.
 */
export const ACTIVITIES = {
  commands: ['type-command'],
  quiz: ['mcq', 'multi-select', 'match', 'fill-blank', 'order-lines'],
} as const;

export type Activity = keyof typeof ACTIVITIES;

/** A wrong item comes back after this many other items (spec §3.6: 3–5). */
export const RELEARN_GAP = { min: 3, max: 5 } as const;
