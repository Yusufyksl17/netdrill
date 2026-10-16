import { Check, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { QuestionOf } from '@/core/content';
import { cn } from '@/lib/utils';
import { seededShuffle } from './shuffle';
import type { QuestionViewProps } from './types';

/**
 * `match` (spec §4.4), tap-tap: tap an item, then the answer that goes with it. Works the same
 * with a mouse, a finger or the keyboard (Tab + Enter).
 */
export function MatchView({
  question: q,
  seed,
  result,
  onDraft,
}: QuestionViewProps<QuestionOf<'match'>>) {
  const lefts = useMemo(
    () =>
      seededShuffle(
        q.pairs.map((p) => p.left),
        seed,
      ),
    [q, seed],
  );
  const rights = useMemo(
    () => seededShuffle([...q.pairs.map((p) => p.right), ...(q.extraRight ?? [])], seed + 1),
    [q, seed],
  );
  const [pairs, setPairs] = useState<Record<string, string>>({});
  const [active, setActive] = useState<string | undefined>(lefts[0]);
  const checked = result !== undefined;

  function update(next: Record<string, string>) {
    setPairs(next);
    const done = lefts.every((l) => next[l] !== undefined);
    onDraft(
      done
        ? { response: { type: 'match', pairs: next }, answerMode: 'choice', assisted: false }
        : undefined,
    );
    // Move on to the next item without an answer.
    setActive(lefts.find((l) => next[l] === undefined));
  }

  function chooseRight(right: string) {
    if (checked || active === undefined) return;
    const next = Object.fromEntries(Object.entries(pairs).filter(([, r]) => r !== right));
    next[active] = right;
    update(next);
  }

  function chooseLeft(left: string) {
    if (checked) return;
    if (pairs[left] !== undefined && active === left) {
      const next = { ...pairs };
      delete next[left];
      setPairs(next);
      onDraft(undefined);
      return;
    }
    setActive(left);
  }

  const used = new Set(Object.values(pairs));
  const rightOf = (left: string) => q.pairs.find((p) => p.left === left)?.right;

  return (
    <div className="space-y-5">
      <ul className="space-y-2">
        {lefts.map((left) => {
          const chosen = pairs[left];
          const ok = checked ? result.parts?.[left] === 'correct' : undefined;
          return (
            <li key={left}>
              <button
                type="button"
                disabled={checked}
                aria-pressed={active === left}
                onClick={() => chooseLeft(left)}
                className={cn(
                  'w-full rounded-xl border-2 bg-surface px-4 py-3 text-left transition-colors duration-150 disabled:cursor-default',
                  !checked && active === left && 'border-accent',
                  ok === true && 'border-success bg-success/10',
                  ok === false && 'border-danger bg-danger/10',
                )}
              >
                <span className="block font-mono text-sm break-words">{left}</span>
                <span
                  className={cn(
                    'mt-1 flex items-center gap-1.5 text-sm',
                    chosen ? 'text-text' : 'text-muted',
                  )}
                >
                  {ok === true && <Check aria-label="correct" className="size-4 text-success" />}
                  {ok === false && <X aria-label="wrong" className="size-4 text-danger" />}
                  {chosen ?? (active === left ? 'Tap an answer below' : '…')}
                </span>
                {ok === false && (
                  <span className="mt-1 block text-sm text-success">→ {rightOf(left)}</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {!checked && (
        <div role="group" aria-label="Answers" className="flex flex-wrap gap-2">
          {rights.map((right) => (
            <button
              key={right}
              type="button"
              onClick={() => chooseRight(right)}
              className={cn(
                'rounded-full border-2 bg-surface px-4 py-2 text-sm transition-colors duration-150 hover:border-accent',
                used.has(right) && 'opacity-40',
              )}
            >
              {right}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
