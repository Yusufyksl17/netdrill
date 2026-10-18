import { useSyncExternalStore } from 'react';
import { DAILY_GOAL, NEW_PER_DAY } from '@/core/srs/config';
import type { SoundPack } from '@/app/keySound';

/** Learner settings kept on this device (Phase 6 syncs them). */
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
}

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
};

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
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Storage can be unavailable (private mode); the setting still applies for this visit.
  }
  for (const l of listeners) l();
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getSettings,
    getSettings,
  );
}

/** Spec §7.3 "Auto": touch-only devices start in Tokens, everything else in Type. */
export function prefersTokens(): boolean {
  try {
    return window.matchMedia('(pointer: coarse) and (hover: none)').matches;
  } catch {
    return false;
  }
}
