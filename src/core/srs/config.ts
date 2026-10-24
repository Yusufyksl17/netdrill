/**
 * Tunable learning constants (spec §3.3, §6.2, §6.3). Phase 4 adds the FSRS settings here.
 */

export type AnswerMode = 'choice' | 'tokens' | 'typed' | 'ordered' | 'lab';

/**
 * `errorClass` of an attempt where the learner pressed "I don't know" (Joseph, 2026-10-18): an
 * incorrect answer (Again) that also lists the question under Review → Don't know.
 */
export const DONT_KNOW = 'dont-know';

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

/** Session lengths (spec §3.6). Daily Review and the Mistakes queue use `standard`. */
export const SESSION_LENGTHS = { quick: 5, standard: 15, long: 30 } as const;

/**
 * Topic activity lengths the learner picks from (Joseph, 2026-10-23: longer Commands sessions
 * for typing the same commands many times). The first is the default.
 */
export const SESSION_LENGTH_CHOICES = [20, 40] as const;

/**
 * Topic activities (Joseph, Phase 3 check): typing commands is its own activity, so someone who
 * wants to type is not sent through choice questions, and the rest are mixed in Quiz.
 */
export const ACTIVITIES = {
  commands: ['type-command'],
  quiz: ['mcq', 'multi-select', 'match', 'fill-blank', 'order-lines'],
  /** Level 5 (Phase 5): read show outputs, investigate devices. */
  diagnose: ['exhibit', 'investigate'],
  /** Levels 4–5 (Phase 7): configure devices, fix broken networks. */
  labs: ['config-lab', 'troubleshoot-lab'],
} as const;

/**
 * Labs take minutes, not seconds, so they are their own activity and stay out of Daily Review
 * (D-P7-06). A wrong lab still shows up under Mistakes.
 */
export const LAB_TYPES: readonly string[] = ACTIVITIES.labs;

export type Activity = keyof typeof ACTIVITIES;

/**
 * A wrong item comes back at the end of the same session, at most this many times (Joseph,
 * 2026-10-23; replaces spec §3.6's "3–5 items later").
 */
export const RELEARN_MAX = 2;

/**
 * A session asks one template at most this many times (new values each time), with at least
 * SESSION_REPEAT_GAP other questions in between (D-QA-07: one template filled a 40-question
 * session back to back when its topic had few templates with parameters).
 */
export const SESSION_MAX_REPEATS = 3;
export const SESSION_REPEAT_GAP = 3;

// ---------- Scheduler (spec §6.4) ----------

/** FSRS desired retention. */
export const DESIRED_RETENTION = 0.9;

/** New items a Daily Review may introduce per day (default; Profile changes it). */
export const NEW_PER_DAY = 15;

/** Due items a Daily Review shows per day at most. */
export const MAX_REVIEWS_PER_DAY = 200;

/** Daily goal in answers (spec §3.7; Profile changes it). */
export const DAILY_GOAL = 20;
export const DAILY_GOAL_CHOICES = [10, 20, 30, 50] as const;
export const NEW_PER_DAY_CHOICES = [5, 10, 15, 25] as const;

/** Streak freezes per calendar week (Monday to Sunday, spec §3.7). */
export const FREEZES_PER_WEEK = 1;

// ---------- Mastery (spec §3.3, §6.3) ----------

/** The ladder levels that have questions: Recognise … Diagnose (L0 is the Learn card). */
export const LEVELS = [1, 2, 3, 4, 5] as const;
export type Level = (typeof LEVELS)[number];

export const LEVEL_NAMES: Record<0 | Level, string> = {
  0: 'Learn',
  1: 'Recognise',
  2: 'Assemble',
  3: 'Recall',
  4: 'Apply',
  5: 'Diagnose',
};

/** Weighted unassisted correct answers on different days needed to pass a level. */
export const PASS_POINTS = 2.0;

/** Memory (FSRS retrievability) needed now for a level to count as passed. */
export const PASS_RETRIEVABILITY = 0.8;

/** An atom counts as mastered once this level is passed (production, spec §3.3). */
export const MASTERED_LEVEL: Level = 3;

/** Topic exam weights for domain readiness (spec §6.3). */
export const EXAM_WEIGHT = { core: 1.0, supporting: 0.6, extra: 0.2 } as const;

/**
 * Exam mode (spec §7.2): 20 items in 30 minutes. Labs and investigate scenarios take several
 * minutes each, and the match game shows right and wrong pairs while it is played, so the exam
 * uses the other quick types (D-P8-04).
 */
export const EXAM = {
  length: 20,
  minutes: 30,
  types: [
    'mcq',
    'multi-select',
    'fill-blank',
    'order-lines',
    'type-command',
    'exhibit',
  ] as readonly string[],
} as const;
