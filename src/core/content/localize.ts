import type { Localized } from './schema';

/** Languages an explanation can be shown in (spec §4.8). Everything else stays English. */
export type ExplainLang = 'en' | 'tr';

export const EXPLAIN_LANGS: readonly ExplainLang[] = ['en', 'tr'];

/** The text in `lang`, or the English text when it has no translation yet (`fallback`). */
export function pick(
  text: Localized,
  lang: ExplainLang,
): { text: string; lang: ExplainLang; fallback: boolean } {
  const t = lang === 'en' ? undefined : text[lang];
  return t
    ? { text: t, lang, fallback: false }
    : { text: text.en, lang: 'en', fallback: lang !== 'en' };
}

/** Just the string, falling back to English. */
export function localized(text: Localized, lang: ExplainLang): string {
  return pick(text, lang).text;
}
