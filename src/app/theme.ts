export type Theme = 'dark' | 'light';

const STORAGE_KEY = 'netdrill.theme';

/** Current theme as applied on <html data-theme>. Dark is the default (spec §7.5). */
export function getTheme(): Theme {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

/** Apply a theme and remember it on this device. */
export function setTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute('content', theme === 'light' ? '#F7F8FA' : '#0B0F14');
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage can be unavailable (private mode); the theme still applies for this visit.
  }
}
