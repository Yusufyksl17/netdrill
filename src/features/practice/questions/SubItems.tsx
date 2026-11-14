import { Check, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Outcome, SubItem, SubResponse } from '@/core/content';
import { cn } from '@/lib/utils';
import { LocText } from '@/components/LocText';
import { seededShuffle } from './shuffle';

/**
 * The questions under an exhibit or an investigate scenario (spec §4.4 `SubItem`): choose one,
 * choose N, or a short typed answer. Each part is marked after Check: a wrong pick red, the
 * right one green, a wrong typed answer struck through with the right one beside it.
 */
export function SubItems({
  items,
  seed,
  parts,
  onChange,
}: {
  items: SubItem[];
  seed: number;
  /** Per-item results once checked. */
  parts?: Record<string, Outcome>;
  /** Called with every answer so far, or undefined until each item has one. */
  onChange: (answers: Record<string, SubResponse> | undefined) => void;
}) {
  const [answers, setAnswers] = useState<Record<string, SubResponse>>({});
  const checked = parts !== undefined;

  function set(id: string, value: SubResponse | undefined) {
    const next = { ...answers };
    if (value === undefined) delete next[id];
    else next[id] = value;
    setAnswers(next);
    onChange(items.every((i) => next[i.id] !== undefined) ? next : undefined);
  }

  return (
    <ol className="space-y-5">
      {items.map((item, n) => (
        <li key={item.id} className="space-y-2">
          <p className="flex gap-2 font-medium">
            {items.length > 1 && (
              <span className="text-muted tabular-nums" aria-hidden="true">
                {n + 1}.
              </span>
            )}
            <span>
              {item.stem}
              {item.type === 'multi-select' && (
                <span className="text-muted"> (choose {item.selectCount})</span>
              )}
            </span>
          </p>
          {item.type === 'short-answer' ? (
            <ShortAnswer
              item={item}
              outcome={parts?.[item.id]}
              disabled={checked}
              onChange={(text) => set(item.id, text.trim() === '' ? undefined : { text })}
            />
          ) : (
            <Choices
              item={item}
              seed={seed + n}
              outcome={parts?.[item.id]}
              disabled={checked}
              onChange={(selected) =>
                set(item.id, selected.length === 0 ? undefined : { selected })
              }
            />
          )}
        </li>
      ))}
    </ol>
  );
}

function Choices({
  item,
  seed,
  outcome,
  disabled,
  onChange,
}: {
  item: Extract<SubItem, { type: 'mcq' | 'multi-select' }>;
  seed: number;
  outcome?: Outcome;
  disabled: boolean;
  onChange: (selected: string[]) => void;
}) {
  const options = useMemo(
    () => (item.shuffle === false ? item.options : seededShuffle(item.options, seed)),
    [item, seed],
  );
  const [selected, setSelected] = useState<string[]>([]);
  const multi = item.type === 'multi-select';
  const checked = outcome !== undefined;

  function toggle(id: string) {
    if (disabled) return;
    const next = multi
      ? selected.includes(id)
        ? selected.filter((s) => s !== id)
        : [...selected, id]
      : [id];
    setSelected(next);
    onChange(next);
  }

  return (
    <div role="group" aria-label={item.stem} className="grid gap-2 sm:grid-cols-2">
      {options.map((o) => {
        const isSel = selected.includes(o.id);
        const isRight = item.correct.includes(o.id);
        const tone = !checked
          ? isSel
            ? 'border-accent bg-accent/10'
            : 'hover:border-muted'
          : isRight
            ? 'border-success bg-success/10'
            : isSel
              ? 'border-danger bg-danger/10'
              : 'opacity-60';
        const fb = checked && isSel && !isRight ? item.optionFeedback?.[o.id] : undefined;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={isSel}
            disabled={disabled}
            onClick={() => toggle(o.id)}
            className={cn(
              'flex min-h-12 w-full items-center gap-2 rounded-xl border-2 bg-surface px-3 py-2 text-left transition-colors duration-150 disabled:cursor-default',
              tone,
            )}
          >
            {checked && isRight && <Check className="size-4 shrink-0 text-success" />}
            {checked && isSel && !isRight && <X className="size-4 shrink-0 text-danger" />}
            <span className="min-w-0 flex-1">
              <span className="block break-words">{o.text}</span>
              {fb && (
                <span className="mt-1 block text-sm text-muted">
                  <LocText text={fb} />
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function ShortAnswer({
  item,
  outcome,
  disabled,
  onChange,
}: {
  item: Extract<SubItem, { type: 'short-answer' }>;
  outcome?: Outcome;
  disabled: boolean;
  onChange: (text: string) => void;
}) {
  const [text, setText] = useState('');
  if (outcome !== undefined) {
    const right = outcome === 'correct';
    return (
      <p className="flex flex-wrap items-center gap-2 font-mono">
        <span
          className={cn(
            'rounded-lg border-2 px-3 py-1.5',
            right ? 'border-success bg-success/10' : 'border-danger bg-danger/10 line-through',
          )}
        >
          {text || '—'}
        </span>
        {!right && (
          <span className="rounded-lg border-2 border-success bg-success/10 px-3 py-1.5">
            {item.accept[0]}
          </span>
        )}
      </p>
    );
  }
  return (
    <input
      value={text}
      disabled={disabled}
      onChange={(e) => {
        setText(e.target.value);
        onChange(e.target.value);
      }}
      autoCapitalize="off"
      autoCorrect="off"
      autoComplete="off"
      spellCheck={false}
      aria-label={item.stem}
      placeholder="Type your answer"
      className="h-12 w-full rounded-xl border-2 bg-surface px-3 font-mono outline-none focus:border-accent sm:max-w-xs"
    />
  );
}
