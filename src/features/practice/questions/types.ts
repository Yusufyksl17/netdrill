import type { QuestionResult, Response } from '@/core/content';
import type { AnswerMode } from '@/core/srs/config';
import type { PracticeQuestion } from '@/data/practice';

/** What the learner has entered so far. `undefined` means "nothing to check yet". */
export interface Draft {
  response: Response;
  answerMode: AnswerMode;
  /** `?` or Tab was used (spec §3.4). */
  assisted: boolean;
}

export interface QuestionViewProps<Q extends PracticeQuestion = PracticeQuestion> {
  question: Q;
  /** Seed for shuffling options and chips (stable for one item). */
  seed: number;
  /** Set once the answer was checked; the view then shows what was right and wrong. */
  result?: QuestionResult;
  /** Exam review: mark the learner's own picks as "Your answer" (D-UX-12). */
  review?: boolean;
  onDraft: (draft: Draft | undefined) => void;
  /** Ask the player to check the current answer (Enter in a terminal). */
  onSubmit: () => void;
}
