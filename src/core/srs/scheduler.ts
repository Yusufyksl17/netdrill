import { createEmptyCard, fsrs, State, type Card, type FSRS, type Grade } from 'ts-fsrs';
import { localDate } from '../stats/stats';
import { DESIRED_RETENTION } from './config';
import type { Rating } from './rating';

/**
 * FSRS scheduling (spec §6.1, §6.4). A card's state is never stored as truth: it is rebuilt by
 * replaying the attempt log through `ts-fsrs`, oldest first. Pure: no React, no storage.
 */

export type { Card } from 'ts-fsrs';

export interface ReviewLike {
  questionId: string;
  /** ISO time. */
  answeredAt: string;
  rating: Rating;
}

export interface SchedulerOptions {
  /** `YYYY-MM-DD`; caps every interval at the days left until the exam (spec §6.4). */
  examDate?: string;
  now?: Date;
}

const DAY_MS = 86_400_000;

/** Local midnight at the start of the day of `d`. */
export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Local midnight at the end of the day of `d` (start of the next day). */
export function endOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
}

/** Whole calendar days from `from` to `to` (local), e.g. today → tomorrow = 1. */
export function daysBetween(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS);
}

/** Local midnight at the start of an exam date `YYYY-MM-DD`; undefined when invalid. */
export function examDay(examDate: string | undefined): Date | undefined {
  if (!examDate || !/^\d{4}-\d{2}-\d{2}$/.test(examDate)) return undefined;
  const [y, m, d] = examDate.split('-').map(Number) as [number, number, number];
  const day = new Date(y, m - 1, d);
  return Number.isNaN(day.getTime()) ? undefined : day;
}

/** Days left until the exam, at least 1; undefined without an exam date or once it is past. */
export function examCapDays(examDate: string | undefined, now: Date): number | undefined {
  const day = examDay(examDate);
  if (!day) return undefined;
  const days = daysBetween(now, day);
  return days < 0 ? undefined : Math.max(1, days);
}

/**
 * The FSRS instance. Short-term steps are off: every review schedules whole days, and the
 * same-day repeat is the session's relearning step (§3.6, D-P4-02). Fuzz is off so replaying
 * the same log always gives the same dates on every device.
 */
export function makeScheduler(opts: SchedulerOptions = {}): FSRS {
  const cap = examCapDays(opts.examDate, opts.now ?? new Date());
  return fsrs({
    request_retention: DESIRED_RETENTION,
    enable_fuzz: false,
    enable_short_term: false,
    ...(cap !== undefined ? { maximum_interval: cap } : {}),
  });
}

/** Replay the attempt log into one FSRS card per question template (spec §6.1). */
export function deriveCards(
  attempts: readonly ReviewLike[],
  opts: SchedulerOptions = {},
): Map<string, Card> {
  const f = makeScheduler(opts);
  // FSRS keeps Again < Hard < Good < Easy, which can push Good past maximum_interval, so due
  // dates are also clamped to the day before the exam (spec §6.4: everything gets reviewed).
  const exam = examDay(opts.examDate);
  const lastDue = exam && exam.getTime() - 60_000;
  const sorted = [...attempts].sort((a, b) =>
    a.answeredAt < b.answeredAt ? -1 : a.answeredAt > b.answeredAt ? 1 : 0,
  );
  const cards = new Map<string, Card>();
  for (const a of sorted) {
    const at = new Date(a.answeredAt);
    if (Number.isNaN(at.getTime())) continue;
    const card = cards.get(a.questionId) ?? createEmptyCard<Card>(at);
    const next = f.next(card, at, a.rating as Grade).card;
    if (lastDue !== undefined && next.due.getTime() > lastDue && lastDue > at.getTime()) {
      next.due = new Date(lastDue);
      next.scheduled_days = Math.max(1, daysBetween(at, next.due));
    }
    cards.set(a.questionId, next);
  }
  return cards;
}

/**
 * A card is due today when its due time falls before the end of the local day, so an item
 * scheduled for "tomorrow 22:00" is offered from tomorrow morning on.
 */
export function isDue(card: Card, now: Date = new Date()): boolean {
  return card.state !== State.New && card.due.getTime() < endOfDay(now).getTime();
}

/** Days a due card is late (0 = due today). */
export function overdueDays(card: Card, now: Date = new Date()): number {
  return Math.max(0, daysBetween(card.due, now));
}

/** Chance of recalling the card now, 0–1 (FSRS retrievability). */
export function retrievability(card: Card, now: Date = new Date(), f?: FSRS): number {
  if (card.state === State.New) return 0;
  return (f ?? makeScheduler()).get_retrievability(card, now, false);
}

/** Cards due on each of the next `days` days, today first (overdue counts as today). */
export function dueForecast(
  cards: Iterable<Card>,
  now: Date = new Date(),
  days = 7,
): { date: string; due: number }[] {
  const out = Array.from({ length: days }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() + i);
    return { date: localDate(d), due: 0 };
  });
  for (const card of cards) {
    if (card.state === State.New) continue;
    const i = Math.max(0, daysBetween(now, card.due));
    if (i < days) out[i]!.due++;
  }
  return out;
}
