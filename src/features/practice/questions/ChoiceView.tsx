import { Check, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { QuestionOf } from '@/core/content';
import { cn } from '@/lib/utils';
import { seededShuffle } from './shuffle';
import type { QuestionViewProps } from './types';

type ChoiceQuestion = QuestionOf<'mcq' | 'multi-select'>;

/** `mcq` and `multi-select` (spec §4.4): big tap targets, keys 1–5 on desktop. */
export function ChoiceView({
  question: q,
  seed,
  result,
  review = false,
  onDraft,
}: QuestionViewProps<ChoiceQuestion>) {
  const multi = q.type === 'multi-select';
  const options = useMemo(
    () => (q.shuffle === false ? q.options : seededShuffle(q.options, seed)),
    [q, seed],
  );
  const [selected, setSelected] = useState<string[]>([]);
  const checked = result !== undefined;

  function toggle(id: string) {
    if (checked) return;
    const next = multi
      ? selected.includes(id)
        ? selected.filter((s) => s !== id)
        : [...selected, id]
      : [id];
    setSelected(next);
    onDraft(
      next.length > 0
        ? { response: { type: q.type, selected: next }, answerMode: 'choice', assisted: false }
        : undefined,
    );
  }

  // Keys 1–5 choose an option (spec §7.4).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= options.length) {
        e.preventDefault();
        toggle(options[n - 1]!.id);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="space-y-3">
      <div role="group" aria-label="Options" className="grid gap-3">
        {options.map((o, i) => {
          const isSel = selected.includes(o.id);
          const isRight = q.correct.includes(o.id);
          const tone = !checked
            ? isSel
              ? 'border-accent bg-accent/10'
              : 'hover:border-muted'
            : isRight
              ? 'border-success bg-success/10'
              : isSel
                ? 'border-danger bg-danger/10'
                : 'opacity-60';
          const fb = checked && isSel && !isRight ? q.optionFeedback?.[o.id]?.en : undefined;
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={isSel}
              disabled={checked}
              onClick={() => toggle(o.id)}
              className={cn(
                'flex w-full items-start gap-3 rounded-xl border-2 bg-surface px-4 py-3 text-left transition-colors duration-150 disabled:cursor-default',
                tone,
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border text-xs font-semibold',
                  isSel && !checked && 'border-accent bg-accent text-accent-contrast',
                )}
              >
                {checked && isRight ? (
                  <Check className="size-4 text-success" />
                ) : checked && isSel ? (
                  <X className="size-4 text-danger" />
                ) : (
                  i + 1
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block break-words">{o.text}</span>
                {review && isSel && (
                  <span
                    className={cn(
                      'mt-1 block text-xs font-semibold tracking-wide uppercase',
                      isRight ? 'text-success' : 'text-danger',
                    )}
                  >
                    Your answer
                  </span>
                )}
                {fb && <span className="mt-1 block text-sm text-muted">{fb}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
