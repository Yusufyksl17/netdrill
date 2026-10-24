import type { QuestionResult } from '@/core/content';
import type { PracticeQuestion } from '@/data/practice';

/** Short instruction above each question type. */
export const TYPE_LABEL: Record<PracticeQuestion['type'], string> = {
  mcq: 'Choose one',
  'multi-select': 'Choose all that apply',
  match: 'Match the pairs',
  'fill-blank': 'Fill the blank',
  'order-lines': 'Put the lines in order',
  'type-command': 'Type the command',
  exhibit: 'Read the output',
  investigate: 'Investigate',
  'config-lab': 'Lab',
  'troubleshoot-lab': 'Fix the network',
};

/**
 * "I don't know": an incorrect result with every part wrong, so each question screen shows its
 * right answer as it does after a wrong Check.
 */
export function dontKnowResult(q: PracticeQuestion): QuestionResult {
  const keys =
    q.type === 'fill-blank'
      ? Object.keys(q.blanks)
      : q.type === 'exhibit' || q.type === 'investigate'
        ? q.items.map((i) => i.id)
        : q.type === 'config-lab' || q.type === 'troubleshoot-lab'
          ? [
              ...q.tasks.map((t) => t.id),
              ...(q.type === 'troubleshoot-lab' && q.rootCause ? [q.rootCause.id] : []),
            ]
          : [];
  return {
    outcome: 'incorrect',
    parts: keys.length > 0 ? Object.fromEntries(keys.map((k) => [k, 'incorrect'])) : undefined,
  };
}
