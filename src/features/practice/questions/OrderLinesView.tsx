import { useMemo, useState } from 'react';
import type { QuestionOf } from '@/core/content';
import { cn } from '@/lib/utils';
import { promptsFor } from '../cli';
import { PromptLine, TerminalBox } from '../ui';
import { seededShuffle } from './shuffle';
import type { QuestionViewProps } from './types';

/**
 * `order-lines` (Parsons problem, spec §4.4): tap lines to build the configuration in order;
 * tap a line in the terminal to take it back. Lines that are not needed stay in the tray.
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

  function update(next: number[]) {
    setChosen(next);
    onDraft(
      next.length > 0
        ? {
            response: { type: 'order-lines', lines: next.map((i) => pool[i]!.text) },
            answerMode: 'ordered',
            assisted: false,
          }
        : undefined,
    );
  }

  const correct = checked && result.outcome === 'correct';
  return (
    <div className="space-y-5">
      <TerminalBox
        className={cn(checked && (correct ? 'ring-2 ring-success' : 'ring-2 ring-danger'))}
      >
        {chosen.length === 0 && <PromptLine prompt={prompts[0] ?? ''} />}
        {chosen.map((i, n) => (
          <button
            key={i}
            type="button"
            disabled={checked}
            onClick={() => update(chosen.filter((c) => c !== i))}
            aria-label={`Remove: ${pool[i]!.text}`}
            className="block w-full rounded text-left enabled:hover:bg-white/10"
          >
            <PromptLine prompt={prompts[n] ?? ''}>{pool[i]!.text}</PromptLine>
          </button>
        ))}
      </TerminalBox>
      {checked && !correct && (
        <div className="space-y-1">
          <p className="text-sm font-medium text-success">Correct order</p>
          <TerminalBox>
            {q.lines.map((l, n) => (
              <PromptLine key={n} prompt={promptsFor(q.lines, q.context)[n] ?? ''}>
                {l}
              </PromptLine>
            ))}
          </TerminalBox>
        </div>
      )}
      {!checked && (
        <div role="group" aria-label="Lines" className="grid gap-2">
          {pool.map(({ id, text }) =>
            chosen.includes(id) ? null : (
              <button
                key={id}
                type="button"
                onClick={() => update([...chosen, id])}
                className="rounded-xl border-2 bg-surface px-4 py-2.5 text-left font-mono text-sm transition-colors duration-150 hover:border-accent"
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
