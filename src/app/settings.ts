import { useSyncExternalStore } from 'react';
import { DAILY_GOAL, NEW_PER_DAY, SESSION_LENGTH_CHOICES } from '@/core/srs/config';
import type { SoundPack } from '@/app/keySound';

/** Learner settings kept on this device; the learning ones also sync to the account (D-P6-04). */
export interface Settings {
  /** Answer mode for typed commands (spec §7.3). */
  answerMode: 'auto' | 'type' | 'tokens';
  /** IOS-style Tab completion and `?` help in the terminal (spec §5.6). */
  cliHelp: boolean;
  /** Answers per day for the goal ring and streak (spec §3.7). */
  dailyGoal: number;
  /** New items a Daily Review may introduce per day (spec §6.4). */
  newPerDay: number;
  /** `YYYY-MM-DD` or empty: caps review intervals (spec §6.4). */
  examDate: string;
  /** Topics the learner has already studied (onboarding): Daily Review brings in their new items. */
  studiedTopics: string[];
  /** The first-run screens were completed or skipped. */
  onboarded: boolean;
  /** Mechanical keyboard sound while typing commands (on by default except on phones). */
  keySound: boolean;
  /** Which recorded keyboard the sound uses. */
  keyPack: SoundPack;
  /** Keyboard sound volume, 0 … 1. */
  keyVolume: number;
  /** Questions in a Commands, Quiz or Diagnose session (Joseph, 2026-10-23: 20 or 40). */
  sessionLength: number;
  /** Time of the daily calendar reminder, "HH:MM" (per device, D-P9-11). */
  reminderTime: string;
  /**
   * "Start over" per topic (D-UX-11): topic id → ISO time of the reset. Answers in that topic
   * from before the time no longer count. Nothing is deleted, so every device agrees.
   */
  topicResets: TopicResets;
}

export type TopicResets = Record<string, string>;

const KEY = 'netdrill.settings';
const DEFAULTS: Settings = {
  answerMode: 'auto',
  cliHelp: true,
  dailyGoal: DAILY_GOAL,
  newPerDay: NEW_PER_DAY,
  examDate: '',
  studiedTopics: [],
  onboarded: false,
  keySound: !prefersTokens(),
  keyPack: 'deep',
  keyVolume: 0.6,
  sessionLength: SESSION_LENGTH_CHOICES[0],
  reminderTime: '19:00',
  topicResets: {},
};

/**
 * Settings that follow the learner across devices (spec §8.6, last write wins). Answer mode,
 * sound and theme stay per device: a phone and a PC want different ones.
 */
export const SYNCED_SETTINGS = [
  'dailyGoal',
  'newPerDay',
  'examDate',
  'studiedTopics',
  'onboarded',
  'cliHelp',
  'sessionLength',
  'topicResets',
] as const satisfies readonly (keyof Settings)[];
export type SyncedSettings = Pick<Settings, (typeof SYNCED_SETTINGS)[number]>;

const UPDATED_KEY = 'netdrill.settings.updatedAt';

let current: Settings = read();
const listeners = new Set<() => void>();

function read(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

export function getSettings(): Settings {
  return current;
}

export function updateSettings(patch: Partial<Settings>): void {
  const changed = SYNCED_SETTINGS.some(
    (k) => k in patch && JSON.stringify(patch[k]) !== JSON.stringify(current[k]),
  );
  write({ ...current, ...patch }, changed ? new Date().toISOString() : undefined);
}

/** When a synced setting last changed on this device (ISO), or `''` if never. */
export function settingsUpdatedAt(): string {
  try {
    return localStorage.getItem(UPDATED_KEY) ?? '';
  } catch {
    return '';
  }
}

/** The synced part of the settings, as stored in the account. */
export function syncedSettings(s: Settings = current): SyncedSettings {
  return Object.fromEntries(SYNCED_SETTINGS.map((k) => [k, s[k]])) as SyncedSettings;
}

/**
 * Apply settings that came from the account. Unknown keys and values of the wrong type are
 * ignored, so an older or newer app version cannot break this one.
 */
export function applyRemoteSettings(remote: Record<string, unknown>, updatedAt: string): void {
  const patch: Partial<Record<keyof Settings, unknown>> = {};
  for (const k of SYNCED_SETTINGS) {
    const value = remote[k];
    const fallback = DEFAULTS[k];
    const ok = Array.isArray(fallback)
      ? Array.isArray(value) && value.every((v) => typeof v === 'string')
      : k === 'topicResets'
        ? isTopicResets(value)
        : typeof value === typeof fallback;
    if (ok) patch[k] = value;
  }
  write({ ...current, ...(patch as Partial<Settings>) }, updatedAt);
}

function isTopicResets(value: unknown): value is TopicResets {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((v) => typeof v === 'string' && !Number.isNaN(Date.parse(v)))
  );
}

/** The topic resets in a settings object from the account; `{}` when missing or malformed. */
export function readTopicResets(value: unknown): TopicResets {
  return isTopicResets(value) ? value : {};
}

/**
 * Resets from two devices together: for each topic the later one wins. Resets are merged, not
 * last-write-wins, so a setting changed on another device cannot undo a reset made here.
 */
export function mergeTopicResets(a: TopicResets, b: TopicResets): TopicResets {
  const out: TopicResets = { ...a };
  for (const [topic, at] of Object.entries(b)) {
    const mine = out[topic];
    if (mine === undefined || Date.parse(at) > Date.parse(mine)) out[topic] = at;
  }
  return out;
}

export function sameTopicResets(a: TopicResets, b: TopicResets): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}

/** Start a topic over (D-UX-11): its answers so far stop counting, on every synced device. */
export function resetTopic(topicId: string, now: Date = new Date()): void {
  updateSettings({ topicResets: { ...current.topicResets, [topicId]: now.toISOString() } });
}

/** Resets that came from the account, merged in without changing when settings last changed here. */
export function applyMergedTopicResets(topicResets: TopicResets): void {
  write({ ...current, topicResets });
}

export function subscribeSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function write(next: Settings, updatedAt?: string) {
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
    if (updatedAt) localStorage.setItem(UPDATED_KEY, updatedAt);
  } catch {
    // Storage can be unavailable (private mode); the setting still applies for this visit.
  }
  for (const l of listeners) l();
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribeSettings, getSettings, getSettings);
}

/** Spec §7.3 "Auto": touch-only devices start in Tokens, everything else in Type. */
export function prefersTokens(): boolean {
  try {
    return window.matchMedia('(pointer: coarse) and (hover: none)').matches;
  } catch {
    return false;
  }
}
