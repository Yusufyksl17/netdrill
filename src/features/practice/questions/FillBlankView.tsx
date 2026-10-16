import { useMemo, useState } from 'react';
import type { QuestionOf } from '@/core/content';
import { cn } from '@/lib/utils';
import { promptsFor } from '../cli';
import { PromptLine, TerminalBox } from '../ui';
import { seededShuffle } from './shuffle';
import type { QuestionViewProps } from './types';

const BLANK = /(\{\{\d+\}\})/;

/** `fill-blank` (spec §4.4): tap a word chip to fill the highlighted blank. */
export function FillBlankView({
  question: q,
  seed,
  result,
  onDraft,
}: QuestionViewProps<QuestionOf<'fill-blank'>>) {
  const keys = useMemo(
    () => q.template.flatMap((l) => [...l.matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1]!)),
    [q],
  );
  const [values, setValues] = useState<Record<string, string>>({});
  const [active, setActive] = useState<string | undefined>(keys[0]);
  const checked = result !== undefined;
  const blank = active !== undefined ? q.blanks[active] : undefined;
  const choices = useMemo(
    () => (blank?.choices ? seededShuffle(blank.choices, seed + Number(active)) : undefined),
    [blank, seed, active],
  );
  const canonical = Object.fromEntries(keys.map((k) => [k, q.blanks[k]!.accept[0]!]));
  const filled = q.template.map((l) =>
    l.replace(/\{\{(\d+)\}\}/g, (_, k: string) => values[k] ?? canonical[k]!),
  );
  const prompts = promptsFor(filled, q.context);

  function set(key: string, value: string) {
    const next = { ...values, [key]: value };
    setValues(next);
    const done = keys.every((k) => (next[k] ?? '').trim() !== '');
    onDraft(
      done
        ? { response: { type: 'fill-blank', blanks: next }, answerMode: 'ordered', assisted: false }
        : undefined,
    );
    if (value.trim() !== '' && blank?.choices) {
      setActive(keys.find((k) => k !== key && next[k] === undefined) ?? key);
    }
  }

  return (
    <div className="space-y-5">
      <TerminalBox>
        {q.template.map((line, i) => (
          <PromptLine key={i} prompt={prompts[i] ?? ''}>
            <span>
              {line.split(BLANK).map((part, j) => {
                const m = /^\{\{(\d+)\}\}$/.exec(part);
                if (!m) return <span key={j}>{part}</span>;
                const key = m[1]!;
                const ok = checked ? result.parts?.[key] === 'correct' : undefined;
                const value = values[key];
                const tone = cn(
                  'mx-0.5 inline-block min-w-16 rounded-md border-b-2 px-2 text-center',
                  ok === undefined && active === key && 'border-accent bg-accent/20',
                  ok === undefined && active !== key && 'border-[#8b98a5] bg-white/5',
                  ok === true && 'border-success bg-success/20',
                  ok === false && 'border-danger bg-danger/20 line-through',
                );
                if (!q.blanks[key]?.choices && !checked) {
                  return (
                    <input
                      key={j}
                      aria-label={`Blank ${key}`}
                      value={value ?? ''}
                      onFocus={() => setActive(key)}
                      onChange={(e) => set(key, e.target.value)}
                      autoCapitalize="off"
                      autoCorrect="off"
                      spellCheck={false}
                      className={cn(tone, 'w-28 text-[#e6edf3] outline-none')}
                    />
                  );
                }
                return (
                  <span key={j}>
                    <button
                      type="button"
                      disabled={checked}
                      aria-label={`Blank ${key}${value ? `: ${value}` : ''}`}
                      aria-pressed={active === key}
                      onClick={() => setActive(key)}
                      className={tone}
                    >
                      {value ?? ' '}
                    </button>
                    {ok === false && (
                      <span className="mx-0.5 text-success">{q.blanks[key]!.accept[0]}</span>
                    )}
                  </span>
                );
              })}
            </span>
          </PromptLine>
        ))}
      </TerminalBox>
      {!checked && choices && (
        <div role="group" aria-label="Words" className="flex flex-wrap gap-2">
          {choices.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => active !== undefined && set(active, c)}
              className={cn(
                'rounded-full border-2 bg-surface px-4 py-2 font-mono text-sm transition-colors duration-150 hover:border-accent',
                active !== undefined && values[active] === c && 'border-accent bg-accent/10',
              )}
            >
              {c}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
