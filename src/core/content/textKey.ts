/**
 * A short, stable key for an English text (32-bit FNV-1a in base 36). Translation packs map these
 * keys to the translated text, so a pack does not repeat the English (D-P9-10).
 */
export function textKey(en: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < en.length; i++) {
    h ^= en.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/** True for a localised text object: `{ en: string, …other languages }`. */
export function isLocalized(value: unknown): value is Record<string, string> & { en: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as { en?: unknown }).en === 'string'
  );
}

/** Calls `visit` on every localised text inside `data` (objects and arrays, depth first). */
export function eachLocalized(
  data: unknown,
  visit: (text: Record<string, string> & { en: string }) => void,
): void {
  if (Array.isArray(data)) {
    for (const item of data) eachLocalized(item, visit);
    return;
  }
  if (typeof data !== 'object' || data === null) return;
  if (isLocalized(data)) {
    visit(data);
    return;
  }
  for (const value of Object.values(data)) eachLocalized(value, visit);
}
