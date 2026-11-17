import { useEffect, useSyncExternalStore } from 'react';
import { useSettings } from '@/app/settings';
import type { ExplainLang } from '@/core/content/localize';
import { eachLocalized, textKey } from '@/core/content/textKey';

/**
 * Translation packs (D-P9-10). The bundled content carries only English; a language pack is
 * loaded on demand and its texts are written into the loaded content, so `pick()` and
 * `LocText` find them where they always did (`text.tr`).
 */

const PACKS: Record<
  Exclude<ExplainLang, 'en'>,
  () => Promise<{ default: Record<string, string> }>
> = {
  tr: () => import('virtual:translations/tr'),
};

const ready = new Set<ExplainLang>(['en']);
const pending = new Map<ExplainLang, Promise<void>>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Loads a language pack once and merges it into the content. */
export function loadTranslations(lang: ExplainLang): Promise<void> {
  if (lang === 'en' || ready.has(lang)) return Promise.resolve();
  let p = pending.get(lang);
  if (!p) {
    p = Promise.all([PACKS[lang](), import('./content')]).then(([pack, content]) => {
      eachLocalized(content.loadBundledContent().bundle, (text) => {
        const t = pack.default[textKey(text.en)];
        if (t) text[lang] = t;
      });
      ready.add(lang);
      for (const l of listeners) l();
    });
    pending.set(lang, p);
  }
  return p;
}

/**
 * The explanation language to show now: the learner's choice once its pack is loaded, English
 * until then (no flash of "EN" badges). Loads the pack when needed.
 */
export function useExplainLang(): ExplainLang {
  const { explainLang } = useSettings();
  const loaded = useSyncExternalStore(subscribe, () => ready.has(explainLang));
  useEffect(() => {
    if (!loaded) void loadTranslations(explainLang);
  }, [explainLang, loaded]);
  return loaded ? explainLang : 'en';
}
