import { useMemo } from 'react';
import { useSettings, type Settings } from '@/app/settings';
import { DONT_KNOW, LAB_TYPES, MAX_REVIEWS_PER_DAY } from '@/core/srs/config';
import { computeMastery, isUnlocked, topicMastery, type AtomMastery } from '@/core/srs/mastery';
import { deriveCards, dueForecast, isDue, overdueDays, type Card } from '@/core/srs/scheduler';
import { computeStreak, type StreakInfo } from '@/core/stats/streak';
import { visibleAttempts } from '@/core/stats/resets';
import { localDate, solvedQuestions } from '@/core/stats/stats';
import type { ReviewCandidate, SessionCandidate } from '@/core/practice/session';
import { useAttempts, type Attempt } from './db';
import { practiceContent, type PracticeContent, type PracticeQuestion } from './practice';

/**
 * The learning loop's state (spec §6): FSRS cards, mastery, streak, today's due and new items
 * and the Mistakes queue, all derived from the attempt log and the settings.
 */

export interface LearningState {
  /** Answers that count: those from before a topic's "Start over" are left out (D-UX-11). */
  attempts: Attempt[];
  cards: Map<string, Card>;
  mastery: Map<string, AtomMastery>;
  streak: StreakInfo;
  /** Due today, most overdue first, at most `MAX_REVIEWS_PER_DAY` (labs excluded, D-P7-06). */
  due: PracticeQuestion[];
  /** Templates answered for the first time today. */
  newToday: number;
  /** New items Daily Review may still bring in today. */
  newLeft: number;
  /** New, gate-open templates in the learner's topics, in course order. */
  newAvailable: PracticeQuestion[];
  /** All new templates in the learner's topics, gate or not, in course order. */
  newAll: PracticeQuestion[];
  /** Topics Daily Review draws new items from: studied (onboarding) or started. */
  activeTopics: string[];
  /** Latest answer was not correct (and not "I don't know"); most recent first. */
  mistakes: PracticeQuestion[];
  /** Latest answer was "I don't know"; most recent first. */
  dontKnow: PracticeQuestion[];
  forecast: { date: string; due: number }[];
  topicMastery: (topicId: string) => number;
}

export function learningState(
  content: PracticeContent,
  attempts: Attempt[],
  settings: Pick<Settings, 'dailyGoal' | 'newPerDay' | 'examDate' | 'studiedTopics'> &
    Partial<Pick<Settings, 'topicResets'>>,
  now: Date = new Date(),
): LearningState {
  const opts = { examDate: settings.examDate, now };
  // The streak counts every answer: starting a topic over does not undo the days studied.
  const streak = computeStreak(attempts, settings.dailyGoal, now);
  const counted = visibleAttempts(
    attempts,
    (id) => content.questions.get(id)?.topicId,
    settings.topicResets ?? {},
  );
  const known = counted.filter((a) => content.questions.has(a.questionId));
  const cards = deriveCards(known, opts);
  const questions = [...content.questions.values()];
  const mastery = computeMastery(questions, known, cards, opts);

  const today = localDate(now);
  const firstSeen = new Map<string, string>();
  const latest = new Map<string, Attempt>();
  for (const a of known) {
    if (!firstSeen.has(a.questionId)) firstSeen.set(a.questionId, a.answeredAt);
    const prev = latest.get(a.questionId);
    if (!prev || prev.answeredAt <= a.answeredAt) latest.set(a.questionId, a);
  }
  const newToday = [...firstSeen.values()].filter((t) => localDate(new Date(t)) === today).length;

  const due = questions
    .filter((q) => !LAB_TYPES.includes(q.type) && !q.scenarioOnly)
    .filter((q) => {
      const card = cards.get(q.id);
      return card !== undefined && isDue(card, now);
    })
    .sort((a, b) => cards.get(a.id)!.due.getTime() - cards.get(b.id)!.due.getTime())
    .slice(0, MAX_REVIEWS_PER_DAY);

  const started = new Set(known.map((a) => content.questions.get(a.questionId)!.topicId));
  let activeTopics = content.topics
    .filter((t) => settings.studiedTopics.includes(t.id) || started.has(t.id))
    .filter((t) => content.byTopic.has(t.id))
    .map((t) => t.id);
  if (activeTopics.length === 0) {
    const first = content.topics.find((t) => content.byTopic.has(t.id));
    activeTopics = first ? [first.id] : [];
  }
  const order = new Map(content.topics.map((t) => [t.id, t.order]));
  const newAll = activeTopics
    .flatMap((t) => content.byTopic.get(t) ?? [])
    .filter((q) => !cards.has(q.id) && !LAB_TYPES.includes(q.type))
    .sort((a, b) => order.get(a.topicId)! - order.get(b.topicId)! || a.level - b.level);
  const newAvailable = newAll.filter((q) => isUnlocked(q, mastery));

  const notCorrect = [...latest.values()]
    .filter((a) => a.outcome !== 'correct')
    .sort((a, b) => b.answeredAt.localeCompare(a.answeredAt));
  const mistakes = notCorrect
    .filter((a) => a.errorClass !== DONT_KNOW)
    .map((a) => content.questions.get(a.questionId)!);
  const dontKnow = notCorrect
    .filter((a) => a.errorClass === DONT_KNOW)
    .map((a) => content.questions.get(a.questionId)!);

  return {
    attempts: counted,
    cards,
    mastery,
    streak,
    due,
    newToday,
    newLeft: Math.max(0, settings.newPerDay - newToday),
    newAvailable,
    newAll,
    activeTopics,
    mistakes,
    dontKnow,
    forecast: dueForecast(cards.values(), now),
    topicMastery: (topicId) =>
      topicMastery((content.atomsByTopic.get(topicId) ?? []).map((a) => mastery.get(a.id))),
  };
}

/** The learning state, refreshed after each answer. `undefined` while loading. */
export function useLearning(): LearningState | undefined {
  const attempts = useAttempts();
  const settings = useSettings();
  const { dailyGoal, newPerDay, examDate, studiedTopics, topicResets } = settings;
  return useMemo(
    () =>
      attempts &&
      learningState(practiceContent(), attempts, {
        dailyGoal,
        newPerDay,
        examDate,
        studiedTopics,
        topicResets,
      }),
    [attempts, dailyGoal, newPerDay, examDate, studiedTopics, topicResets],
  );
}

/** Candidates for a topic session: how often each template was seen and whether it is due. */
export function topicCandidates(
  questions: PracticeQuestion[],
  state: LearningState,
  now: Date = new Date(),
): SessionCandidate[] {
  const seen = new Map<string, number>();
  for (const a of state.attempts) seen.set(a.questionId, (seen.get(a.questionId) ?? 0) + 1);
  const solved = solvedQuestions(state.attempts);
  return questions.map((q) => {
    const card = state.cards.get(q.id);
    return {
      id: q.id,
      type: q.type,
      level: q.level,
      atoms: q.atoms,
      seen: seen.get(q.id) ?? 0,
      due: card && isDue(card, now) ? overdueDays(card, now) : undefined,
      varies: 'params' in q && q.params !== undefined && Object.keys(q.params).length > 0,
      needs: practiceContent().prereqs.get(q.id),
      solved: solved.has(q.id),
    };
  });
}

/**
 * New items for Daily Review. Filtered to one activity (Commands only), the learner chose the
 * question type, so the ladder gate is skipped like the spec's challenge mode (D-P4-05).
 */
export function newItems(state: LearningState, types?: readonly string[]): PracticeQuestion[] {
  return types ? state.newAll.filter((q) => types.includes(q.type)) : state.newAvailable;
}

/** Candidates for Daily Review: today's due items and the new items allowed in. */
export function reviewCandidates(
  content: PracticeContent,
  state: LearningState,
  types?: readonly string[],
  now: Date = new Date(),
): ReviewCandidate[] {
  const order = new Map(content.topics.map((t) => [t.id, t.order]));
  const pick = (q: PracticeQuestion) => !types || types.includes(q.type);
  const toCandidate = (q: PracticeQuestion, isNew: boolean): ReviewCandidate => {
    const card = state.cards.get(q.id);
    return {
      id: q.id,
      type: q.type,
      topicId: q.topicId,
      topicOrder: order.get(q.topicId) ?? 0,
      level: q.level,
      due: card ? overdueDays(card, now) : undefined,
      isNew,
      unlocked: true,
    };
  };
  return [
    ...state.due.filter(pick).map((q) => toCandidate(q, false)),
    ...newItems(state, types).map((q) => toCandidate(q, true)),
  ];
}
