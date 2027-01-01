/**
 * "Start over" on a topic (D-UX-11). A reset is a time per topic, not a delete: answers in that
 * topic from before the time stop counting for progress, cards, mastery and mistakes. The answer
 * log itself stays whole (sync is append-only, spec §8.6), so the streak and the data download
 * still include them, and a second device that holds the old answers agrees once it syncs.
 */

interface AttemptLike {
  questionId: string;
  answeredAt: string;
}

export function visibleAttempts<T extends AttemptLike>(
  attempts: T[],
  topicOf: (questionId: string) => string | undefined,
  resets: Readonly<Record<string, string>>,
): T[] {
  const times = new Map(Object.entries(resets).map(([t, at]) => [t, Date.parse(at)]));
  if (times.size === 0) return attempts;
  return attempts.filter((a) => {
    const topic = topicOf(a.questionId);
    const resetAt = topic === undefined ? undefined : times.get(topic);
    return resetAt === undefined || Date.parse(a.answeredAt) >= resetAt;
  });
}
