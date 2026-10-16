import { EASY_THRESHOLD_MS, type AnswerMode } from './config';

/** FSRS rating: Again, Hard, Good, Easy (spec §6.2). */
export type Rating = 1 | 2 | 3 | 4;

export interface RatingInput {
  outcome: 'correct' | 'partial' | 'incorrect';
  /** Hint, `?`, Tab, "I guessed" or a second try. */
  assisted: boolean;
  answerMode: AnswerMode;
  durationMs?: number;
}

/** Map one answer to an FSRS rating (spec §6.2). */
export function rateAnswer({ outcome, assisted, answerMode, durationMs }: RatingInput): Rating {
  if (outcome === 'incorrect') return 1;
  if (outcome === 'partial' || assisted) return 2;
  const easy = EASY_THRESHOLD_MS[answerMode];
  if (easy !== undefined && durationMs !== undefined && durationMs < easy) return 4;
  return 3;
}
