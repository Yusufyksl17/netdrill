import { buildSession } from '@/core/practice/session';
import { ACTIVITIES, LAB_TYPES, type Activity } from '@/core/srs/config';
import { topicCandidates, type LearningState } from '@/data/learning';
import type { PracticeQuestion } from '@/data/practice';

/**
 * Questions a topic session asks: the chosen 20/40, or each lab once in Labs (D-P7-06), at most
 * 50. Shared by the session and the topic page so the card and the counter agree (D-UX-10).
 */
export function topicSessionLength(
  questions: PracticeQuestion[],
  activity: string | null,
  requested: number,
): number {
  const labCount = questions.filter((q) => LAB_TYPES.includes(q.type)).length;
  return Math.min(Math.max(1, activity === 'labs' ? labCount : requested), 50);
}

/**
 * How many questions the activity's session will ask right now. Within one learning state the
 * count does not depend on the shuffle, so the topic page can show it before the start.
 */
export function plannedSessionSize(
  questions: PracticeQuestion[],
  learning: LearningState,
  activity: Activity,
  requested: number,
): number {
  return buildSession(topicCandidates(questions, learning), {
    length: topicSessionLength(questions, activity, requested),
    seed: 0,
    types: ACTIVITIES[activity],
  }).length;
}
