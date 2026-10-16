import { Check, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { QuestionOf } from '@/core/content';
import { orderMarks } from '@/core/practice/orderMarks';
import { cn } from '@/lib/utils';
import { promptsFor } from '../cli';
import { PromptLine, TerminalBox } from '../ui';
import { seededShuffle } from './shuffle';
import type { QuestionViewProps } from './types';

/**
 * `order-lines` (Parsons problem, spec §4.4): tap lines to build the configuration in order;
 * tap a line in the terminal to take it back. Lines that are not needed stay in the tray.
 * Check is ready once every step has a line; after Check a wrong line is struck through with
 * the right line next to it, like fill-blank (Joseph, Phase 3 check).
 */
export function OrderLinesView({
  question: q,
  seed,
  result,
  onDraft,
}: QuestionViewProps<QuestionOf<'order-lines'>>) {
  const pool = useMemo(
    () =>
      seededShuffle([...q.lines, ...(q.distractors ?? [])], seed).map((text, i) => ({
        id: i,
        text,
      })),
    [q, seed],
  );
  const [chosen, setChosen] = useState<number[]>([]);
  const checked = result !== undefined;
  const lines = chosen.map((i) => pool[i]!.text);
  const prompts = promptsFor(lines, q.context);
  const steps = q.lines.length;
  const marks = checked ? orderMarks(q, lines) : undefined;

  function update(next: number[]) {
    setChosen(next);
    onDraft(
      next.length === steps
        ? {
            response: { type: 'order-lines', lines: next.map((i) => pool[i]!.text) },
            answerMode: 'ordered',
            assisted: false,
          }
        : undefined,
    );
  }

  return (
    <div className="space-y-4">
      <TerminalBox>
        {chosen.length === 0 && <PromptLine prompt={prompts[0] ?? ''} />}
        {chosen.map((i, n) => {
          const ok = marks?.placed[n];
          return (
            <button
              key={i}
              type="button"
              disabled={checked}
              onClick={() => update(chosen.filter((c) => c !== i))}
              aria-label={`${ok === true ? 'Right: ' : ok === false ? 'Wrong: ' : 'Remove: '}${pool[i]!.text}`}
              className={cn(
                'flex w-full items-start gap-2 rounded px-1 text-left enabled:hover:bg-white/10',
                ok === true && 'bg-success/15',
                ok === false && 'bg-danger/20',
              )}
            >
              <span className="min-w-0 flex-1">
                <PromptLine prompt={prompts[n] ?? ''}>
                  <span className={cn(ok === false && 'text-danger line-through')}>
                    {pool[i]!.text}
                  </span>
                  {ok === false && marks?.expected[n] && (
                    <span className="text-success"> {marks.expected[n]}</span>
                  )}
                </PromptLine>
              </span>
              {ok === true && (
                <Check className="mt-1.5 size-4 shrink-0 text-success" aria-hidden="true" />
              )}
              {ok === false && (
                <X className="mt-1.5 size-4 shrink-0 text-danger" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </TerminalBox>
      {!checked && (
        <p className="text-sm text-muted" aria-live="polite">
          {chosen.length} / {steps} lines
        </p>
      )}
      {!checked && (
        <div role="group" aria-label="Lines" className="grid gap-2">
          {pool.map(({ id, text }) =>
            chosen.includes(id) ? null : (
              <button
                key={id}
                type="button"
                disabled={chosen.length >= steps}
                onClick={() => update([...chosen, id])}
                className="rounded-xl border-2 bg-surface px-4 py-2.5 text-left font-mono text-sm transition-colors duration-150 hover:border-accent disabled:opacity-40"
              >
                {text}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}
