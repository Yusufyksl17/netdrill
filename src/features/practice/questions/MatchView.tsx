import { Check } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { QuestionOf } from '@/core/content';
import { cn } from '@/lib/utils';
import { seededShuffle } from './shuffle';
import type { QuestionViewProps } from './types';

type Side = 'left' | 'right';

/** How long a wrong pair stays red before it can be tried again. */
const WRONG_MS = 600;
/** Pause after the last pair, so the learner sees it turn green before the feedback bar. */
const FINISH_MS = 450;

/**
 * `match` (spec §4.4) as a two-column tile game (Joseph, Phase 4 check: the list with "…" rows
 * felt like a chore). Tap a tile on either side, then its partner: a right pair turns green and
 * stays done, a wrong pair shakes red and lets go. The round checks itself when every item is
 * matched. Grading uses the first answer tried for each item, so a lucky second try does not
 * count as correct (D-P4-12).
 */
export function MatchView({
  question: q,
  seed,
  result,
  onDraft,
  onSubmit,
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
  const answer = useMemo(() => new Map(q.pairs.map((p) => [p.left, p.right])), [q]);
  const [selected, setSelected] = useState<{ side: Side; value: string }>();
  const [done, setDone] = useState<Set<string>>(() => new Set());
  const [wrong, setWrong] = useState<{ left: string; right: string }>();
  const firstTry = useRef<Record<string, string>>({});
  const submit = useRef(onSubmit);
  useEffect(() => {
    submit.current = onSubmit;
  });
  const checked = result !== undefined;
  const finished = done.size === lefts.length;

  // The round checks itself once every item is matched.
  useEffect(() => {
    if (!finished || checked) return;
    const timer = window.setTimeout(() => submit.current(), FINISH_MS);
    return () => window.clearTimeout(timer);
  }, [finished, checked]);

  function tryPair(left: string, right: string) {
    if (firstTry.current[left] === undefined) firstTry.current[left] = right;
    setSelected(undefined);
    if (answer.get(left) !== right) {
      setWrong({ left, right });
      window.setTimeout(() => setWrong(undefined), WRONG_MS);
      return;
    }
    const next = new Set(done).add(left);
    setDone(next);
    if (next.size === lefts.length) {
      onDraft({
        response: { type: 'match', pairs: { ...firstTry.current } },
        answerMode: 'choice',
        assisted: false,
      });
    }
  }

  function tap(side: Side, value: string) {
    if (checked || finished) return;
    if (!selected || selected.side === side) {
      setSelected(
        selected?.side === side && selected.value === value ? undefined : { side, value },
      );
      return;
    }
    if (side === 'left') tryPair(value, selected.value);
    else tryPair(selected.value, value);
  }

  const doneRights = new Set([...done].map((l) => answer.get(l)!));

  function tile(side: Side, value: string) {
    const isDone = side === 'left' ? done.has(value) : doneRights.has(value);
    const isWrong = side === 'left' ? wrong?.left === value : wrong?.right === value;
    const isSelected = selected?.side === side && selected.value === value;
    return (
      <button
        key={value}
        type="button"
        disabled={isDone || checked}
        aria-pressed={isSelected}
        onClick={() => tap(side, value)}
        className={cn(
          'flex min-h-16 w-full items-center gap-2 rounded-2xl border-2 border-b-4 bg-surface px-3 py-2 text-left text-sm leading-snug transition-all duration-150 active:translate-y-0.5 disabled:cursor-default',
          side === 'left' && 'font-mono break-words',
          !isDone && !isWrong && 'hover:border-accent',
          isSelected && 'border-accent bg-accent/15',
          isWrong && 'animate-shake border-danger bg-danger/15',
          isDone && 'border-success/50 bg-success/10 text-muted',
        )}
      >
        <span className="min-w-0 flex-1">{value}</span>
        {isDone && <Check aria-label="matched" className="size-4 shrink-0 text-success" />}
      </button>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3">
      <div role="group" aria-label="Items" className="space-y-3">
        {lefts.map((l) => tile('left', l))}
      </div>
      <div role="group" aria-label="Answers" className="space-y-3">
        {rights.map((r) => tile('right', r))}
      </div>
    </div>
  );
}
