import Dexie, { type EntityTable } from 'dexie';
import { useEffect, useState } from 'react';
import type { AnswerMode } from '@/core/srs/config';
import type { Rating } from '@/core/srs/rating';

/**
 * Local data in IndexedDB (spec §8.4). Attempts are append-only events; cards are a cache that
 * Phase 4 derives from them.
 */

export interface Attempt {
  /** `crypto.randomUUID()` on the device. */
  id: string;
  questionId: string;
  questionRev: number;
  variantSeed?: string;
  /** ISO time. */
  answeredAt: string;
  outcome: 'correct' | 'partial' | 'incorrect';
  rating: Rating;
  answerMode: AnswerMode;
  hintsUsed: number;
  guessed: boolean;
  durationMs?: number;
  errorClass?: string;
  /** 0 | 1: IndexedDB cannot index booleans. */
  synced: 0 | 1;
}

export interface Card {
  questionId: string;
  due: string;
}

export interface KvRow {
  key: string;
  value: unknown;
}

class NetDrillDb extends Dexie {
  attempts!: EntityTable<Attempt, 'id'>;
  cards!: EntityTable<Card, 'questionId'>;
  kv!: EntityTable<KvRow, 'key'>;

  constructor() {
    super('netdrill');
    this.version(1).stores({
      attempts: 'id, questionId, answeredAt, synced',
      cards: 'questionId, due',
      kv: 'key',
    });
  }
}

export const db = new NetDrillDb();

const listeners = new Set<() => void>();

/** Save one answer and return its id. Never throws: practice keeps working when storage is unavailable. */
export async function recordAttempt(
  attempt: Omit<Attempt, 'id' | 'synced'>,
): Promise<string | undefined> {
  try {
    const id = crypto.randomUUID();
    await db.attempts.add({ ...attempt, id, synced: 0 });
    notifyAttemptsChanged();
    return id;
  } catch (e) {
    console.warn('Could not save the attempt', e);
    return undefined;
  }
}

/** Tell open pages to reload the attempt log (after a sync, an import or an erase). */
export function notifyAttemptsChanged(): void {
  for (const l of listeners) l();
}

export async function listAttempts(): Promise<Attempt[]> {
  try {
    return await db.attempts.orderBy('answeredAt').toArray();
  } catch (e) {
    console.warn('Could not read attempts', e);
    return [];
  }
}

/** All attempts, oldest first; refreshes after each new attempt. `undefined` while loading. */
export function useAttempts(): Attempt[] | undefined {
  const [attempts, setAttempts] = useState<Attempt[]>();
  useEffect(() => {
    let alive = true;
    const load = () => {
      void listAttempts().then((list) => {
        if (alive) setAttempts(list);
      });
    };
    load();
    listeners.add(load);
    return () => {
      alive = false;
      listeners.delete(load);
    };
  }, []);
  return attempts;
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  try {
    const row = await db.kv.get(key);
    return row ? (row.value as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  try {
    await db.kv.put({ key, value });
  } catch (e) {
    console.warn('Could not save the setting', e);
  }
}
