import { useSyncExternalStore } from 'react';

/**
 * PWA state (spec §8.7): a waiting new version, the browser's install prompt, being online, and
 * how many sessions the learner finished (the install card waits for the second one).
 */

/** Chrome's `beforeinstallprompt` event; not in the DOM typings. */
export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaState {
  /** A new version is installed and waits for a reload. */
  needRefresh: boolean;
  installPrompt: InstallPromptEvent | null;
  online: boolean;
}

let state: PwaState = {
  needRefresh: false,
  installPrompt: null,
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
};
let updateSW: ((reload?: boolean) => Promise<void>) | undefined;
const listeners = new Set<() => void>();

function set(patch: Partial<PwaState>): void {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function usePwa(): PwaState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
}

/** Register the service worker and listen for install and network events. Call once. */
export function installPwa(): void {
  window.addEventListener('online', () => set({ online: true }));
  window.addEventListener('offline', () => set({ online: false }));
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    set({ installPrompt: e as InstallPromptEvent });
  });
  window.addEventListener('appinstalled', () => set({ installPrompt: null }));
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  void import('virtual:pwa-register').then(({ registerSW }) => {
    updateSW = registerSW({
      onNeedRefresh: () => set({ needRefresh: true }),
      // A long-open tab still learns about a new version: check every hour.
      onRegisteredSW: (_url, reg) => {
        if (reg) setInterval(() => void reg.update(), 60 * 60 * 1000);
      },
    });
  });
}

/** Switch to the waiting version; the page reloads. */
export function applyUpdate(): void {
  const sw = navigator.serviceWorker;
  // The register helper reloads only when this tab started under an older worker. A tab from
  // a first visit has no worker in control and simply reloads into the new version.
  if (sw?.controller) {
    sw.addEventListener('controllerchange', () => window.location.reload(), { once: true });
    void updateSW?.(true);
  } else {
    void updateSW?.(true).then(() => setTimeout(() => window.location.reload(), 300));
  }
}

export function dismissUpdate(): void {
  set({ needRefresh: false });
}

/** Show the browser's install dialog (Android/desktop Chrome and Edge). */
export async function promptInstall(): Promise<void> {
  const ev = state.installPrompt;
  if (!ev) return;
  await ev.prompt();
  await ev.userChoice;
  set({ installPrompt: null });
}

/** Running as an installed app. */
export function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** iPhone/iPad Safari, which has no install prompt: it gets a "Share → Add to Home Screen" card. */
export function isIos(): boolean {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac with touch.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

const SESSIONS_KEY = 'netdrill.sessionsDone';
const INSTALL_DISMISSED_KEY = 'netdrill.installDismissed';

export function sessionsDone(): number {
  try {
    return Number(localStorage.getItem(SESSIONS_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

/** Count a finished session (the summary screen was reached). */
export function countSessionDone(): void {
  try {
    localStorage.setItem(SESSIONS_KEY, String(sessionsDone() + 1));
  } catch {
    // Storage unavailable: the install card simply waits.
  }
}

export function installDismissed(): boolean {
  try {
    return localStorage.getItem(INSTALL_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissInstall(): void {
  try {
    localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
  } catch {
    // Ignore: the card hides for this visit anyway.
  }
}
