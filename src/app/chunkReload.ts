/**
 * After a new deploy, an open tab still asks for the old build's lazy chunks, which no longer
 * exist ("Failed to fetch dynamically imported module"). Reloading the page loads the new
 * build. A timestamp in sessionStorage stops a reload loop when the chunk is really broken.
 */

const KEY = 'netdrill.chunkReloadAt';
const GUARD_MS = 30_000;
let pending = false;

/** A reload was started in this page and has not happened yet. */
export function reloadPending(): boolean {
  return pending;
}

/** A failed lazy import (Chrome, Firefox and Safari word it differently) or a failed preload. */
export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Loading chunk .* failed/i.test(
    message,
  );
}

/** Reload once to pick up the new build. Returns false when a reload just happened. */
export function reloadOnce(now: number = Date.now()): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY));
    if (last && now - last < GUARD_MS) return false;
    sessionStorage.setItem(KEY, String(now));
  } catch {
    // Without storage there is no loop guard: show the error screen instead.
    return false;
  }
  pending = true;
  window.location.reload();
  return true;
}

/** Vite fires this when preloading a chunk fails; reload instead of crashing later. */
export function installChunkReload(): void {
  window.addEventListener('vite:preloadError', (event) => {
    if (reloadOnce()) event.preventDefault();
  });
}
