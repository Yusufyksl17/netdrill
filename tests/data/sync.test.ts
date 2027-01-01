import { beforeEach, describe, expect, it } from 'vitest';
import {
  getSettings,
  settingsUpdatedAt,
  updateSettings,
  type SyncedSettings,
} from '@/app/settings';
import { db, type Attempt } from '@/data/db';
import {
  CURSOR_KEY,
  fromRemote,
  PULL_OVERLAP_MS,
  PULL_PAGE,
  pullAttempts,
  pushAttempts,
  syncOnce,
  syncSettings,
  toRemote,
  type NewRemoteAttempt,
  type RemoteAttempt,
  type RemoteSettings,
  type SyncApi,
} from '@/data/sync';

/** An in-memory stand-in for the Supabase tables and the `pull_attempts` function. */
class FakeServer implements SyncApi {
  rows: RemoteAttempt[] = [];
  settings: RemoteSettings | null = null;
  clock = Date.parse('2026-10-23T10:00:00.000Z');
  calls = { insert: 0, pull: 0 };

  now() {
    this.clock += 1000;
    return new Date(this.clock).toISOString();
  }

  async insertAttempts(rows: NewRemoteAttempt[]) {
    this.calls.insert++;
    const created = this.now();
    for (const r of rows)
      if (!this.rows.some((x) => x.id === r.id)) this.rows.push({ ...r, created_at: created });
  }

  async pullAttempts(afterCreated: string | null, afterId: string | null, limit: number) {
    this.calls.pull++;
    const key = (r: RemoteAttempt) => [Date.parse(r.created_at), r.id] as const;
    return [...this.rows]
      .sort((a, b) => key(a)[0] - key(b)[0] || a.id.localeCompare(b.id))
      .filter((r) => {
        if (afterCreated === null) return true;
        const t = Date.parse(r.created_at);
        const after = Date.parse(afterCreated);
        return t > after || (t === after && r.id > afterId!);
      })
      .slice(0, limit);
  }

  async getSettings() {
    return this.settings;
  }

  async putSettings(settings: SyncedSettings, updatedAt: string) {
    this.settings = { settings: { ...settings }, updated_at: updatedAt };
  }
}

let n = 0;
function attempt(over: Partial<Attempt> = {}): Attempt {
  n++;
  return {
    id: crypto.randomUUID(),
    questionId: `vlans.q${n}`,
    questionRev: 1,
    answeredAt: new Date(Date.parse('2026-10-20T08:00:00.000Z') + n * 1000).toISOString(),
    outcome: 'correct',
    rating: 3,
    answerMode: 'typed',
    hintsUsed: 0,
    guessed: false,
    synced: 0,
    ...over,
  };
}

/** A fresh device: empty local database. */
async function newDevice() {
  await db.attempts.clear();
  await db.kv.clear();
}

beforeEach(async () => {
  await newDevice();
  localStorage.clear();
});

describe('row mapping', () => {
  it('round-trips an attempt through the server shape', () => {
    const a = attempt({ variantSeed: '42', durationMs: 5300, errorClass: 'dont-know' });
    const back = fromRemote({ ...toRemote(a), created_at: '2026-10-23T10:00:00.123456+00:00' });
    expect(back).toEqual({ ...a, synced: 1 });
  });

  it('keeps the app ISO form for times Postgres returns with +00:00', () => {
    const a = attempt();
    const r = { ...toRemote(a), answered_at: '2026-10-20T08:00:01+00:00', created_at: 'x' };
    expect(fromRemote(r).answeredAt).toBe('2026-10-20T08:00:01.000Z');
    expect(fromRemote(r)).not.toHaveProperty('variantSeed');
  });
});

// fake-indexeddb is slow with thousands of rows when the whole suite runs in parallel.
describe('push (spec §8.6)', () => {
  it('sends unsynced attempts once and marks them synced', async () => {
    const server = new FakeServer();
    await db.attempts.bulkAdd([attempt(), attempt(), attempt({ synced: 1 })]);
    expect(await pushAttempts(server)).toBe(2);
    expect(server.rows).toHaveLength(2);
    expect(await db.attempts.where('synced').equals(0).count()).toBe(0);
    expect(await pushAttempts(server)).toBe(0);
    expect(server.calls.insert).toBe(1);
  });

  it('is idempotent when a push is repeated (e.g. the app closed before marking)', async () => {
    const server = new FakeServer();
    const rows = [attempt(), attempt()];
    await db.attempts.bulkAdd(rows);
    await pushAttempts(server);
    await db.attempts.toCollection().modify({ synced: 0 });
    await pushAttempts(server);
    expect(server.rows).toHaveLength(2);
  });

  it('sends large logs in batches of 500', async () => {
    const server = new FakeServer();
    await db.attempts.bulkAdd(Array.from({ length: 1203 }, () => attempt()));
    expect(await pushAttempts(server)).toBe(1203);
    expect(server.calls.insert).toBe(3);
    expect(server.rows).toHaveLength(1203);
  }, 30_000);
});

describe('pull (spec §8.6)', () => {
  it('pages through the server rows with a cursor and stores the new ones', async () => {
    const server = new FakeServer();
    const remote = Array.from({ length: PULL_PAGE + 250 }, () => toRemote(attempt()));
    await server.insertAttempts(remote.slice(0, PULL_PAGE));
    await server.insertAttempts(remote.slice(PULL_PAGE));
    expect(await pullAttempts(server)).toBe(PULL_PAGE + 250);
    expect(await db.attempts.count()).toBe(PULL_PAGE + 250);
    expect(await db.attempts.where('synced').equals(1).count()).toBe(PULL_PAGE + 250);
    const cursor = (await db.kv.get(CURSOR_KEY))?.value as { createdAt: string };
    expect(cursor.createdAt).toBe(server.rows.at(-1)!.created_at);
    // Nothing new: rows inside the overlap come again but are not added twice.
    expect(await pullAttempts(server)).toBe(0);
    expect(await db.attempts.count()).toBe(PULL_PAGE + 250);
    // Long after: one call, nothing back.
    server.calls.pull = 0;
    await db.kv.put({
      key: CURSOR_KEY,
      value: { ...cursor, createdAt: new Date(server.clock + PULL_OVERLAP_MS * 2).toISOString() },
    });
    expect(await pullAttempts(server)).toBe(0);
    expect(server.calls.pull).toBe(1);
  }, 30_000);

  it('picks up a row that committed late, just before the cursor', async () => {
    const server = new FakeServer();
    await server.insertAttempts([toRemote(attempt())]);
    await pullAttempts(server);
    // Another device's insert started earlier but became visible only now.
    const late = toRemote(attempt());
    const cursor = (await db.kv.get(CURSOR_KEY))!.value as { createdAt: string };
    server.rows.push({
      ...late,
      created_at: new Date(Date.parse(cursor.createdAt) - PULL_OVERLAP_MS / 2).toISOString(),
    });
    expect(await pullAttempts(server)).toBe(1);
    expect(await db.attempts.get(late.id)).toBeDefined();
  });

  it('marks a local attempt synced when it is already on the server', async () => {
    const server = new FakeServer();
    const a = attempt();
    await server.insertAttempts([toRemote(a)]);
    await db.attempts.add(a);
    expect(await pullAttempts(server)).toBe(0);
    expect((await db.attempts.get(a.id))!.synced).toBe(1);
  });
});

describe('guest → account merge (spec §8.6)', () => {
  it('two devices end with the union of their answers', async () => {
    const server = new FakeServer();
    const phone = [attempt(), attempt(), attempt()];
    const pc = [attempt(), attempt()];

    await db.attempts.bulkAdd(phone);
    await syncOnce(server);
    await newDevice();
    await db.attempts.bulkAdd(pc);
    const result = await syncOnce(server);
    expect(result).toEqual({ pushed: 2, pulled: 3 });
    const ids = (await db.attempts.toArray()).map((a) => a.id).sort();
    expect(ids).toEqual([...phone, ...pc].map((a) => a.id).sort());
    expect(server.rows).toHaveLength(5);

    // Back on the phone: it gets the PC's two answers.
    await newDevice();
    await db.attempts.bulkAdd(phone.map((a) => ({ ...a, synced: 1 as const })));
    await db.kv.put({
      key: CURSOR_KEY,
      value: { createdAt: server.rows[0]!.created_at, id: phone[0]!.id },
    });
    server.clock += PULL_OVERLAP_MS * 2;
    expect(await pullAttempts(server)).toBe(2);
    expect(await db.attempts.count()).toBe(5);
  });
});

describe('settings: last write wins (spec §8.6)', () => {
  it('uploads local settings when the account has none', async () => {
    const server = new FakeServer();
    updateSettings({ dailyGoal: 30 });
    await syncSettings(server);
    expect(server.settings?.settings.dailyGoal).toBe(30);
    expect(server.settings?.updated_at).toBe(settingsUpdatedAt());
    // Device-only settings stay out of the account.
    expect(server.settings?.settings).not.toHaveProperty('keySound');
    expect(server.settings?.settings).not.toHaveProperty('answerMode');
  });

  it('a newer account copy replaces older local settings', async () => {
    const server = new FakeServer();
    updateSettings({ dailyGoal: 10 });
    server.settings = {
      settings: {
        dailyGoal: 50,
        examDate: '2027-01-15',
        studiedTopics: ['vlans'],
        keySound: false,
      },
      updated_at: new Date(Date.now() + 60_000).toISOString(),
    };
    await syncSettings(server);
    expect(getSettings().dailyGoal).toBe(50);
    expect(getSettings().examDate).toBe('2027-01-15');
    expect(getSettings().studiedTopics).toEqual(['vlans']);
  });

  it('newer local settings overwrite the account copy', async () => {
    const server = new FakeServer();
    server.settings = { settings: { dailyGoal: 50 }, updated_at: '2026-01-01T00:00:00.000Z' };
    updateSettings({ dailyGoal: 20 });
    await syncSettings(server);
    expect(server.settings.settings.dailyGoal).toBe(20);
  });

  it('on the first sign-in on a device the account settings win', async () => {
    const server = new FakeServer();
    server.settings = { settings: { dailyGoal: 50 }, updated_at: '2026-01-01T00:00:00.000Z' };
    updateSettings({ dailyGoal: 20 });
    await syncSettings(server, true);
    expect(getSettings().dailyGoal).toBe(50);
  });

  it('ignores values of the wrong type from the account', async () => {
    const server = new FakeServer();
    updateSettings({ dailyGoal: 20, studiedTopics: [] });
    server.settings = {
      settings: { dailyGoal: 'lots', studiedTopics: [1, 2] },
      updated_at: new Date(Date.now() + 60_000).toISOString(),
    };
    await syncSettings(server);
    expect(getSettings().dailyGoal).toBe(20);
    expect(getSettings().studiedTopics).toEqual([]);
  });
});

describe('topic resets: merged, not last write wins (D-UX-11)', () => {
  it('a reset on one device reaches the other, even after it changed another setting', async () => {
    const server = new FakeServer();
    // Phone: starts NAT over and syncs.
    updateSettings({ topicResets: { nat: '2027-01-01T18:00:00.000Z' } });
    await syncSettings(server);
    expect(server.settings?.settings.topicResets).toEqual({ nat: '2027-01-01T18:00:00.000Z' });
    // PC: had not synced yet and changed its daily goal after the phone's reset.
    localStorage.clear();
    updateSettings({ topicResets: {}, dailyGoal: 40 });
    server.settings!.updated_at = '2026-01-01T00:00:00.000Z';
    await syncSettings(server);
    // The PC's newer goal wins, and the reset is kept on both sides.
    expect(getSettings().topicResets).toEqual({ nat: '2027-01-01T18:00:00.000Z' });
    expect(server.settings?.settings.dailyGoal).toBe(40);
    expect(server.settings?.settings.topicResets).toEqual({ nat: '2027-01-01T18:00:00.000Z' });
  });

  it('keeps the later reset per topic and adds local ones to a newer account copy', async () => {
    const server = new FakeServer();
    updateSettings({
      topicResets: { nat: '2027-01-01T10:00:00.000Z', vlans: '2027-01-01T10:00:00.000Z' },
    });
    server.settings = {
      settings: { dailyGoal: 50, topicResets: { nat: '2027-01-01T12:00:00.000Z' } },
      updated_at: new Date(Date.now() + 60_000).toISOString(),
    };
    await syncSettings(server);
    const both = { nat: '2027-01-01T12:00:00.000Z', vlans: '2027-01-01T10:00:00.000Z' };
    expect(getSettings().dailyGoal).toBe(50);
    expect(getSettings().topicResets).toEqual(both);
    expect(server.settings.settings.topicResets).toEqual(both);
  });

  it('an account copy from an older app version without resets does not drop them', async () => {
    const server = new FakeServer();
    updateSettings({ topicResets: { nat: '2027-01-01T10:00:00.000Z' } });
    server.settings = {
      settings: { dailyGoal: 50 },
      updated_at: new Date(Date.now() + 60_000).toISOString(),
    };
    await syncSettings(server);
    expect(getSettings().topicResets).toEqual({ nat: '2027-01-01T10:00:00.000Z' });
    expect(server.settings.settings.topicResets).toEqual({ nat: '2027-01-01T10:00:00.000Z' });
  });

  it('ignores malformed resets from the account', async () => {
    const server = new FakeServer();
    updateSettings({ topicResets: {} });
    server.settings = {
      settings: { topicResets: { nat: 'yesterday' } },
      updated_at: new Date(Date.now() + 60_000).toISOString(),
    };
    await syncSettings(server);
    expect(getSettings().topicResets).toEqual({});
  });
});
