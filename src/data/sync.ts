import {
  applyMergedTopicResets,
  applyRemoteSettings,
  getSettings,
  mergeTopicResets,
  readTopicResets,
  sameTopicResets,
  settingsUpdatedAt,
  syncedSettings,
  type SyncedSettings,
} from '@/app/settings';
import { db, notifyAttemptsChanged, type Attempt } from './db';

/**
 * Sync engine (spec §8.6). Attempts are append-only events with client UUIDs, so sync is a
 * union: push the unsynced ones, pull what other devices pushed. Card state is derived from the
 * attempt log, so a pull only has to tell the pages to reload. Settings: last write wins.
 *
 * The engine talks to the server through `SyncApi`, so tests run it against a fake.
 */

/** A row of `public.attempts`. */
export interface RemoteAttempt {
  id: string;
  question_id: string;
  question_rev: number;
  variant_seed: string | null;
  answered_at: string;
  outcome: Attempt['outcome'];
  rating: Attempt['rating'];
  answer_mode: Attempt['answerMode'];
  hints_used: number;
  guessed: boolean;
  duration_ms: number | null;
  error_class: string | null;
  /** Server time; the pull cursor. Kept as the server's string (microseconds). */
  created_at: string;
}

export type NewRemoteAttempt = Omit<RemoteAttempt, 'created_at'>;

export interface RemoteSettings {
  settings: Record<string, unknown>;
  updated_at: string;
}

export interface SyncApi {
  /** Insert-only: rows whose id already exists are skipped (`ON CONFLICT DO NOTHING`). */
  insertAttempts(rows: NewRemoteAttempt[]): Promise<void>;
  /** Rows after `(afterCreated, afterId)` in `(created_at, id)` order; all rows when null. */
  pullAttempts(
    afterCreated: string | null,
    afterId: string | null,
    limit: number,
  ): Promise<RemoteAttempt[]>;
  getSettings(): Promise<RemoteSettings | null>;
  putSettings(settings: SyncedSettings, updatedAt: string): Promise<void>;
}

export const PUSH_BATCH = 500;
export const PULL_PAGE = 1000;
/**
 * A pull starts this far before the cursor. `created_at` is set when a transaction starts, so
 * a row from a slow insert on another device can commit after a later one was pulled; the
 * overlap picks it up. Rows already here are skipped by id.
 */
export const PULL_OVERLAP_MS = 2 * 60 * 1000;
const ZERO_UUID = '00000000-0000-0000-0000-000000000000';

export const CURSOR_KEY = 'syncCursor';

export interface SyncCursor {
  createdAt: string;
  id: string;
}

export function toRemote(a: Attempt): NewRemoteAttempt {
  return {
    id: a.id,
    question_id: a.questionId,
    question_rev: a.questionRev,
    variant_seed: a.variantSeed ?? null,
    answered_at: a.answeredAt,
    outcome: a.outcome,
    rating: a.rating,
    answer_mode: a.answerMode,
    hints_used: a.hintsUsed,
    guessed: a.guessed,
    duration_ms: a.durationMs ?? null,
    error_class: a.errorClass ?? null,
  };
}

export function fromRemote(r: RemoteAttempt): Attempt {
  return {
    id: r.id,
    questionId: r.question_id,
    questionRev: r.question_rev,
    ...(r.variant_seed !== null && { variantSeed: r.variant_seed }),
    // Postgres returns `+00:00`; keep the app's `Z` ISO form so string sorting stays right.
    answeredAt: new Date(r.answered_at).toISOString(),
    outcome: r.outcome,
    rating: r.rating,
    answerMode: r.answer_mode,
    hintsUsed: r.hints_used,
    guessed: r.guessed,
    ...(r.duration_ms !== null && { durationMs: r.duration_ms }),
    ...(r.error_class !== null && { errorClass: r.error_class }),
    synced: 1,
  };
}

/** Push every unsynced attempt; returns how many were sent. */
export async function pushAttempts(api: SyncApi): Promise<number> {
  let sent = 0;
  for (;;) {
    const batch = await db.attempts.where('synced').equals(0).limit(PUSH_BATCH).toArray();
    if (batch.length === 0) return sent;
    await api.insertAttempts(batch.map(toRemote));
    await db.attempts.bulkUpdate(
      batch.map((a) => ({ key: a.id, changes: { synced: 1 as const } })),
    );
    sent += batch.length;
    if (batch.length < PUSH_BATCH) return sent;
  }
}

/** Pull attempts other devices pushed; returns how many were new here. */
export async function pullAttempts(api: SyncApi): Promise<number> {
  const saved = (await db.kv.get(CURSOR_KEY))?.value as SyncCursor | undefined;
  let after: SyncCursor | null = saved
    ? {
        createdAt: new Date(Date.parse(saved.createdAt) - PULL_OVERLAP_MS).toISOString(),
        id: ZERO_UUID,
      }
    : null;
  let cursor = saved;
  let added = 0;
  for (;;) {
    const page = await api.pullAttempts(after?.createdAt ?? null, after?.id ?? null, PULL_PAGE);
    if (page.length > 0) {
      added += await storePulled(page);
      const last = page[page.length - 1]!;
      after = { createdAt: last.created_at, id: last.id };
      if (!cursor || Date.parse(last.created_at) >= Date.parse(cursor.createdAt)) cursor = after;
      await db.kv.put({ key: CURSOR_KEY, value: cursor });
    }
    if (page.length < PULL_PAGE) break;
  }
  if (added > 0) notifyAttemptsChanged();
  return added;
}

async function storePulled(rows: RemoteAttempt[]): Promise<number> {
  const local = await db.attempts.bulkGet(rows.map((r) => r.id));
  const missing = rows.filter((_, i) => local[i] === undefined).map(fromRemote);
  const pushedElsewhere = local.filter((a) => a !== undefined && a.synced === 0);
  await db.transaction('rw', db.attempts, async () => {
    if (missing.length > 0) await db.attempts.bulkAdd(missing);
    if (pushedElsewhere.length > 0)
      await db.attempts.bulkUpdate(
        pushedElsewhere.map((a) => ({ key: a!.id, changes: { synced: 1 as const } })),
      );
  });
  return missing.length;
}

/**
 * Last write wins (spec §8.6). `preferRemote` is for the first sign-in on a device: the
 * account's settings come to the device instead of the guest defaults replacing them.
 *
 * Topic resets (D-UX-11) are merged instead: both sides keep every reset, the later one per
 * topic, so a reset on the phone is not lost when the PC changes another setting later.
 */
export async function syncSettings(api: SyncApi, preferRemote = false): Promise<void> {
  const remote = await api.getSettings();
  const local = settingsUpdatedAt();
  const remoteTime = remote ? Date.parse(remote.updated_at) : NaN;
  const localTime = local ? Date.parse(local) : NaN;
  const localResets = getSettings().topicResets;
  const remoteResets = readTopicResets(remote?.settings.topicResets);
  const merged = mergeTopicResets(localResets, remoteResets);
  const serverBehind = remote !== null && !sameTopicResets(merged, remoteResets);
  if (remote && (preferRemote || !local || remoteTime > localTime)) {
    applyRemoteSettings(
      { ...remote.settings, topicResets: merged },
      new Date(remoteTime).toISOString(),
    );
    if (serverBehind) await api.putSettings(syncedSettings(), new Date().toISOString());
  } else if (!remote || localTime > remoteTime || serverBehind) {
    if (!sameTopicResets(merged, localResets)) applyMergedTopicResets(merged);
    await api.putSettings(syncedSettings(), local || new Date().toISOString());
  } else if (!sameTopicResets(merged, localResets)) {
    applyMergedTopicResets(merged);
  }
}

/** One full sync: push first, so the pull never brings back our own rows as new. */
export async function syncOnce(
  api: SyncApi,
  opts: { preferRemoteSettings?: boolean } = {},
): Promise<{ pushed: number; pulled: number }> {
  const pushed = await pushAttempts(api);
  const pulled = await pullAttempts(api);
  await syncSettings(api, opts.preferRemoteSettings);
  return { pushed, pulled };
}
