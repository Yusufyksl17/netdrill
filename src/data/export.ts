import { z } from 'zod';
import { getSettings, type Settings } from '@/app/settings';
import { db, notifyAttemptsChanged, type Attempt } from './db';
import { DRILL_KEYS } from './drills';

/**
 * "Download my data" (spec §8.5): every answer and the settings as one JSON file. Works for
 * guests and signed-in learners. The same file can be imported back, for example after a reset
 * or on a device without an account.
 */

export interface ExportFile {
  app: 'NetDrill';
  format: 1;
  exportedAt: string;
  settings: Settings;
  attempts: Omit<Attempt, 'synced'>[];
}

export async function buildExport(now: Date = new Date()): Promise<ExportFile> {
  const attempts = await db.attempts.orderBy('answeredAt').toArray();
  return {
    app: 'NetDrill',
    format: 1,
    exportedAt: now.toISOString(),
    settings: getSettings(),
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropped from the file
    attempts: attempts.map(({ synced, ...a }) => a),
  };
}

export async function downloadExport(): Promise<void> {
  const data = await buildExport();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `netdrill-data-${data.exportedAt.slice(0, 10)}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const attemptSchema = z.object({
  id: z.uuid(),
  questionId: z.string().min(1),
  questionRev: z.number().int(),
  variantSeed: z.string().optional(),
  answeredAt: z.iso.datetime(),
  outcome: z.enum(['correct', 'partial', 'incorrect']),
  rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  answerMode: z.enum(['choice', 'tokens', 'typed', 'ordered', 'lab']),
  hintsUsed: z.number().int().min(0),
  guessed: z.boolean(),
  durationMs: z.number().int().min(0).optional(),
  errorClass: z.string().optional(),
});

const fileSchema = z.object({
  app: z.literal('NetDrill'),
  format: z.literal(1),
  attempts: z.array(attemptSchema),
});

/**
 * Add the answers from an export file. Answers already here (same id) are skipped, so importing
 * twice changes nothing. Settings in the file are not applied.
 */
export async function importData(text: string): Promise<{ added: number; skipped: number }> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('This is not a NetDrill data file.');
  }
  const parsed = fileSchema.safeParse(json);
  if (!parsed.success) throw new Error('This is not a NetDrill data file (or it is damaged).');
  const rows = [...new Map(parsed.data.attempts.map((a) => [a.id, a])).values()];
  const local = await db.attempts.bulkGet(rows.map((a) => a.id));
  const missing = rows.filter((_, i) => local[i] === undefined);
  await db.attempts.bulkAdd(missing.map((a) => ({ ...a, synced: 0 as const })));
  if (missing.length > 0) notifyAttemptsChanged();
  return { added: missing.length, skipped: parsed.data.attempts.length - missing.length };
}

/** Remove every answer from this device (the learner asked, after a confirmation). */
export async function eraseDevice(): Promise<void> {
  await db.transaction('rw', db.attempts, db.cards, db.kv, async () => {
    await db.attempts.clear();
    await db.cards.clear();
    // Drill progress (port cards, subnetting best scores) is progress too.
    await db.kv.bulkDelete(DRILL_KEYS);
  });
  notifyAttemptsChanged();
}
