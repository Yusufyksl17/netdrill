import { Check, Lightbulb, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { RichText } from '@/components/RichText';
import { Segmented } from '@/components/Segmented';
import {
  isRight,
  LEVEL_LABEL,
  looksComplete,
  makeRound,
  type SubnetLevel,
  type SubnetQuestion,
} from '@/core/drills/subnet';
import { loadSubnetBest, saveSubnetScore } from '@/data/drills';
import { cn } from '@/lib/utils';
import { ProgressBar } from '@/features/practice/ui';

/** Questions per round. */
export const ROUND = 10;

const LEVELS: { value: SubnetLevel; label: string }[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
];

/** Subnetting drill (D-P9-02): ten generated questions, the worked method after each answer. */
export function SubnetDrillPage() {
  const navigate = useNavigate();
  const [level, setLevel] = useState<SubnetLevel>('easy');
  const [round, setRound] = useState<SubnetQuestion[]>();
  const [best, setBest] = useState<Partial<Record<SubnetLevel, number>>>({});

  useEffect(() => {
    void loadSubnetBest().then(setBest);
  }, [round]);

  const start = () => setRound(makeRound(level, ROUND, Date.now() % 1_000_000_007));

  if (round) {
    return (
      <RoundPlayer
        key={round[0]!.prompt}
        level={level}
        questions={round}
        onExit={() => navigate('/practice')}
        onAgain={start}
        onLevels={() => setRound(undefined)}
      />
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-2xl items-center gap-3 px-4 pt-4">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Close drill"
          onClick={() => navigate('/practice')}
        >
          <X className="size-6" />
        </Button>
      </header>
      <main className="mx-auto w-full max-w-md flex-1 space-y-6 px-4 pt-4 pb-8">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Subnetting</h1>
          <p className="text-text">
            {ROUND} quick questions: network, broadcast, hosts, masks and wildcards. After each
            answer you see the method step by step.
          </p>
        </div>
        <div className="space-y-2">
          <p className="text-sm font-semibold">Level</p>
          <Segmented label="Level" options={LEVELS} value={level} onChange={setLevel} />
          <p className="text-sm text-muted">
            Prefixes {LEVEL_LABEL[level]}
            {best[level] !== undefined && ` · best ${best[level]}/${ROUND}`}
          </p>
        </div>
        <CheatSheet />
        <Button onClick={start} className="h-12 w-full rounded-xl text-base font-semibold">
          Start
        </Button>
      </main>
    </div>
  );
}

/** The block-size table: the one thing to memorise for fast subnetting. */
function CheatSheet() {
  const rows = [1, 2, 3, 4, 5, 6, 7, 8].map((bits) => ({
    bits,
    mask: 256 - 2 ** (8 - bits),
    block: 2 ** (8 - bits),
  }));
  return (
    <details className="rounded-xl border bg-surface p-4">
      <summary className="cursor-pointer font-semibold">
        <Lightbulb className="mr-1 inline size-4 text-warning" aria-hidden="true" />
        Cheat sheet: mask values and block sizes
      </summary>
      <table className="mt-3 w-full text-center font-mono text-sm">
        <thead>
          <tr className="text-muted">
            <th className="py-1 font-semibold">bits in the octet</th>
            <th className="py-1 font-semibold">mask</th>
            <th className="py-1 font-semibold">block</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.bits} className="border-t">
              <td className="py-1">{r.bits}</td>
              <td className="py-1">{r.mask}</td>
              <td className="py-1">{r.block}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-sm">
        Block size = 256 − mask value. Subnets start at multiples of the block: for /26 (mask 192,
        block 64) they are .0, .64, .128, .192.
      </p>
    </details>
  );
}

function RoundPlayer({
  level,
  questions,
  onExit,
  onAgain,
  onLevels,
}: {
  level: SubnetLevel;
  questions: SubnetQuestion[];
  onExit: () => void;
  onAgain: () => void;
  onLevels: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState('');
  const [checked, setChecked] = useState<boolean>();
  const [score, setScore] = useState(0);
  const [newBest, setNewBest] = useState<boolean>();
  const input = useRef<HTMLInputElement>(null);
  const done = index >= questions.length;
  const q = questions[Math.min(index, questions.length - 1)]!;

  useEffect(() => {
    if (!done) input.current?.focus();
  }, [index, done]);

  useEffect(() => {
    if (done) void saveSubnetScore(level, score).then(setNewBest);
  }, [done, level, score]);

  const check = (answer = typed) => {
    if (checked !== undefined || !looksComplete(q, answer)) return;
    const right = isRight(q, answer);
    setTyped(answer);
    setChecked(right);
    if (right) setScore((s) => s + 1);
  };
  const next = () => {
    setIndex((i) => i + 1);
    setTyped('');
    setChecked(undefined);
  };

  if (done) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 px-4 text-center">
        <p className="text-sm font-semibold tracking-wide text-accent uppercase">Subnetting</p>
        <h1 className="text-5xl font-bold tabular-nums">
          {score}/{questions.length}
        </h1>
        <p className="text-lg">
          {score === questions.length
            ? 'Perfect round!'
            : score >= questions.length * 0.7
              ? 'Good work. One more round?'
              : 'Keep going: use the cheat sheet and the steps.'}
        </p>
        {newBest && <p className="font-semibold text-success">New best for this level</p>}
        <div className="grid w-full gap-2">
          <Button onClick={onAgain} className="h-12 rounded-xl text-base font-semibold">
            Another round
          </Button>
          <Button variant="outline" onClick={onLevels} className="h-12 rounded-xl text-base">
            Change level
          </Button>
          <Button variant="ghost" onClick={onExit} className="h-12 rounded-xl text-base">
            Done
          </Button>
        </div>
      </main>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-2xl items-center gap-3 px-4 pt-4">
        <Button variant="ghost" size="icon" aria-label="End drill" onClick={onExit}>
          <X className="size-6" />
        </Button>
        <ProgressBar value={index / questions.length} label={`Subnetting: question ${index + 1}`} />
        <span className="w-12 text-right text-sm text-muted tabular-nums">
          {index + 1}/{questions.length}
        </span>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 space-y-5 px-4 pt-6 pb-8">
        <p className="text-sm font-semibold tracking-wide text-accent uppercase">Subnetting</p>
        <h1 className="text-xl leading-snug font-semibold md:text-2xl">
          <RichText text={q.prompt} />
        </h1>
        {q.choices ? (
          <div role="group" aria-label="Options" className="grid grid-cols-2 gap-3">
            {q.choices.map((c) => (
              <button
                key={c}
                type="button"
                disabled={checked !== undefined}
                onClick={() => check(c)}
                className={cn(
                  'rounded-xl border-2 border-b-4 bg-surface px-3 py-4 text-lg font-semibold capitalize transition-colors duration-150 enabled:hover:border-accent',
                  checked !== undefined && c === q.answer && 'border-success text-success',
                  checked === false && c === typed && 'border-danger text-danger',
                )}
              >
                {c}
              </button>
            ))}
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (checked === undefined) check();
              else next();
            }}
          >
            <label htmlFor="drill-answer" className="sr-only">
              Your answer
            </label>
            <input
              id="drill-answer"
              ref={input}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              readOnly={checked !== undefined}
              inputMode="decimal"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder={q.placeholder}
              className={cn(
                'h-14 w-full rounded-xl border-2 bg-surface px-4 font-mono text-xl outline-none focus:border-accent',
                checked === true && 'border-success',
                checked === false && 'border-danger',
              )}
            />
          </form>
        )}
        {checked !== undefined && (
          <div
            aria-live="polite"
            className={cn('space-y-2 rounded-xl p-4', checked ? 'bg-success/10' : 'bg-danger/10')}
          >
            <p className="flex items-center gap-2 font-semibold">
              {checked ? (
                <Check className="size-5 text-success" aria-hidden="true" />
              ) : (
                <X className="size-5 text-danger" aria-hidden="true" />
              )}
              {checked ? 'Right!' : 'Not quite.'}
            </p>
            {!checked && (
              <p>
                Answer: <code className="font-mono text-lg font-semibold">{q.answer}</code>
              </p>
            )}
            <ol className="list-decimal space-y-1 pl-5 text-[15px]">
              {q.steps.map((s) => (
                <li key={s}>
                  <RichText text={s} />
                </li>
              ))}
            </ol>
          </div>
        )}
      </main>
      <footer className="sticky bottom-0 z-10 border-t bg-bg/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl px-4 py-3">
          {checked === undefined ? (
            !q.choices && (
              <Button
                onClick={() => check()}
                disabled={!looksComplete(q, typed)}
                className="ml-auto h-12 min-w-28 rounded-xl text-base font-semibold"
              >
                Check
              </Button>
            )
          ) : (
            <Button
              onClick={next}
              className="ml-auto h-12 min-w-28 rounded-xl text-base font-semibold"
            >
              Continue
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}
