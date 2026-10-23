import { useSyncExternalStore } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { pendingAuthLink } from '@/app/authLink';
import { subscribeSettings, settingsUpdatedAt } from '@/app/settings';
import { db } from './db';
import { getClient, hasStoredSession, remoteApi, supabaseConfigured } from './supabase';
import { CURSOR_KEY, syncOnce } from './sync';

/**
 * Account and sync at run time (spec §8.5–8.6): email-code sign-in, when sync runs, and the
 * state the Profile page shows. NetDrill stays local-first: nothing here blocks practice.
 */

export interface AccountState {
  /** The app was built with a Supabase URL and key. */
  configured: boolean;
  /** Still finding out whether a saved session exists. */
  loading: boolean;
  email?: string;
  syncing: boolean;
  /** ISO time of the last successful sync on this device. */
  lastSyncedAt?: string;
  /** What went wrong in the last sync, in plain words. */
  error?: string;
}

const LAST_SYNC_KEY = 'lastSyncedAt';
/** The account this device last synced with; another account means a fresh merge (D-P6-05). */
const SYNC_USER_KEY = 'syncUserId';
const INTERVAL_MS = 2 * 60 * 1000;
const SETTINGS_DELAY_MS = 3000;

let state: AccountState = { configured: supabaseConfigured, loading: false, syncing: false };
const listeners = new Set<() => void>();

function set(patch: Partial<AccountState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

export function getAccount(): AccountState {
  return state;
}

export function useAccount(): AccountState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getAccount,
    getAccount,
  );
}

let started = false;
let sb: SupabaseClient | undefined;
let userId: string | undefined;

/** Called once at start-up. Guests without a saved session never load the Supabase library. */
export function initAccount(): void {
  if (started || !supabaseConfigured) return;
  started = true;
  installTriggers();
  const link = pendingAuthLink;
  if (link) {
    set({ loading: true });
    void connect()
      .then(async (client) => {
        if (link.kind === 'error') throw new Error(link.message);
        const { error } = await client.auth.setSession({
          access_token: link.accessToken,
          refresh_token: link.refreshToken,
        });
        if (error) throw error;
      })
      .catch((e) => set({ error: friendly(e) }))
      .finally(() => set({ loading: false }));
  } else if (hasStoredSession()) {
    set({ loading: true });
    void connect()
      .catch((e) => set({ error: friendly(e) }))
      .finally(() => set({ loading: false }));
  }
}

async function connect(): Promise<SupabaseClient> {
  if (sb) return sb;
  const client = await getClient();
  if (!sb) {
    sb = client;
    client.auth.onAuthStateChange((_event, session) => {
      // Supabase advises not to await its calls inside this callback.
      window.setTimeout(() => void onSession(session), 0);
    });
    const { data } = await client.auth.getSession();
    await onSession(data.session);
  }
  return client;
}

async function onSession(session: Session | null) {
  if (!session) {
    userId = undefined;
    set({ email: undefined, syncing: false, error: undefined });
    return;
  }
  const first = userId !== session.user.id;
  userId = session.user.id;
  const lastSyncedAt = (await db.kv.get(LAST_SYNC_KEY).catch(() => undefined))?.value as
    string | undefined;
  set({ email: session.user.email, lastSyncedAt });
  if (first) await syncNow();
}

// ---- sign-in -------------------------------------------------------------------------------

/**
 * Email the learner a sign-in code or link (D-P6-09); creates the account on first use. The link
 * returns to the site URL set in Supabase.
 */
export async function sendCode(email: string): Promise<void> {
  const client = await connect();
  const { error } = await client.auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: true },
  });
  if (error) throw new Error(friendly(error));
}

/** Check the emailed code; on success the session starts and the first sync runs. */
export async function verifyCode(email: string, code: string): Promise<void> {
  const client = await connect();
  const { error } = await client.auth.verifyOtp({
    email: email.trim(),
    token: code.replace(/\s/g, ''),
    type: 'email',
  });
  if (error) throw new Error(friendly(error));
}

/** Sign out on this device. Progress stays here and keeps working offline. */
export async function signOut(): Promise<void> {
  const client = await connect();
  await syncNow();
  await client.auth.signOut({ scope: 'local' });
}

/**
 * Delete the account: the server removes the user and, by cascade, every attempt and setting
 * (D-P6-02). Progress on this device stays as a guest's.
 */
export async function deleteAccount(): Promise<void> {
  const client = await connect();
  const { error } = await client.rpc('delete_my_account');
  if (error) throw new Error(friendly(error));
  await forgetSync();
  await client.auth.signOut({ scope: 'local' }).catch(() => undefined);
}

/** The device no longer belongs to an account: everything here counts as unsynced again. */
async function forgetSync() {
  await db.transaction('rw', db.attempts, db.kv, async () => {
    await db.attempts.toCollection().modify({ synced: 0 });
    await db.kv.bulkDelete([CURSOR_KEY, LAST_SYNC_KEY, SYNC_USER_KEY]);
  });
  set({ lastSyncedAt: undefined });
}

// ---- sync ----------------------------------------------------------------------------------

let paused = false;
let running: Promise<void> | undefined;
let again = false;

/** Hold sync while a practice session runs ("I guessed" can still change the last answer). */
export function pauseSync(value: boolean): void {
  if (paused === value) return;
  paused = value;
  if (!value) void syncNow();
}

/** Sync now if signed in, online and not paused. Never throws. */
export function syncNow(): Promise<void> {
  if (!sb || !userId || paused) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  running = run().finally(() => {
    running = undefined;
    if (again) {
      again = false;
      void syncNow();
    }
  });
  return running;
}

async function run() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    set({ error: 'You are offline. Progress is saved here and syncs when you are back online.' });
    return;
  }
  set({ syncing: true });
  try {
    const owner = (await db.kv.get(SYNC_USER_KEY))?.value as string | undefined;
    const newOwner = owner !== userId;
    if (newOwner && owner !== undefined) {
      // Another account synced here before: this device's progress joins the new account.
      await forgetSync();
    }
    await syncOnce(remoteApi(sb!), { preferRemoteSettings: newOwner });
    const now = new Date().toISOString();
    await db.kv.bulkPut([
      { key: SYNC_USER_KEY, value: userId },
      { key: LAST_SYNC_KEY, value: now },
    ]);
    set({ lastSyncedAt: now, error: undefined });
  } catch (e) {
    console.warn('Sync failed', e);
    set({ error: friendly(e) });
  } finally {
    set({ syncing: false });
  }
}

function installTriggers() {
  if (typeof window === 'undefined') return;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncNow();
  });
  window.addEventListener('focus', () => void syncNow());
  window.addEventListener('online', () => void syncNow());
  window.setInterval(() => void syncNow(), INTERVAL_MS);
  let lastSettings = settingsUpdatedAt();
  let timer: number | undefined;
  subscribeSettings(() => {
    const now = settingsUpdatedAt();
    if (now === lastSettings) return;
    lastSettings = now;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void syncNow(), SETTINGS_DELAY_MS);
  });
}

/** Error text for the learner. */
export function friendly(e: unknown): string {
  const err = e as { message?: string; status?: number; code?: string; name?: string };
  const msg = err?.message ?? String(e);
  if (/link is invalid|link.*expired/i.test(msg))
    return 'That sign-in link has expired or was already used. Ask for a new email.';
  if (err?.code === 'otp_expired' || /token has expired|otp/i.test(msg))
    return 'That code is wrong or has expired. Check the latest email or ask for a new code.';
  if (err?.status === 429 || /rate limit/i.test(msg))
    // The free Supabase email sender allows only a few sign-in emails per hour.
    return 'Too many sign-in emails in a short time (the free email service sends only a few per hour). Try again in about an hour; your progress is safe on this device.';
  if (/email/i.test(msg) && /valid|format/i.test(msg)) return 'That email address looks wrong.';
  if (err?.name === 'AuthRetryableFetchError' || /fetch|network|load failed/i.test(msg))
    return 'The sync server could not be reached. Your progress is safe on this device.';
  return msg;
}
