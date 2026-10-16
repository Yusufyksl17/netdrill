import { useSyncExternalStore } from 'react';

/** Learner settings kept on this device (Phase 6 syncs them). */
export interface Settings {
  /** Answer mode for typed commands (spec §7.3). */
  answerMode: 'auto' | 'type' | 'tokens';
  /** IOS-style Tab completion and `?` help in the terminal (spec §5.6). */
  cliHelp: boolean;
}

const KEY = 'netdrill.settings';
const DEFAULTS: Settings = { answerMode: 'auto', cliHelp: true };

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
