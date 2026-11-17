import { useExplainLang } from '@/data/translations';
import { RichText } from '@/components/RichText';
import { pick } from '@/core/content/localize';
import type { Localized } from '@/core/content';

/**
 * An explanation in the learner's explanation language (spec §4.8). When it has no translation
 * yet, the English text shows with a small "EN" badge so the learner knows why.
 */
export function LocText({ text }: { text: Localized }) {
  const explainLang = useExplainLang();
  const p = pick(text, explainLang);
  return (
    <>
      <span lang={p.lang}>
        <RichText text={p.text} />
      </span>
      {p.fallback && (
        <span
          title="Not translated yet"
          className="ml-1.5 inline-block rounded border px-1 align-middle text-[10px] leading-4 font-semibold text-muted"
        >
          EN
        </span>
      )}
    </>
  );
}
