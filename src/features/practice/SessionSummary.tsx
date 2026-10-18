import { CalendarClock, Flame, RotateCcw, Timer, Trophy, TrendingUp } from 'lucide-react';
import { Link } from 'react-router';
import { LEVEL_NAMES } from '@/core/srs/config';
import type { AtomMastery } from '@/core/srs/mastery';
import { Button } from '@/components/ui/button';
import { useLearning } from '@/data/learning';
import { practiceContent } from '@/data/practice';
import { Ring } from './ui';

export interface SessionLogEntry {
  questionId: string;
  outcome: 'correct' | 'partial' | 'incorrect';
  atoms: string[];
  /** A re-asked item after a wrong answer: not counted in the score. */
  retry?: boolean;
}

interface Props {
  /** Where "Done" goes. */
  exitTo: string;
  title: string;
  /** Mastery when the session started, to show the levels passed in it. */
  startMastery: Map<string, AtomMastery>;
  log: SessionLogEntry[];
  bestCombo: number;
  durationMs: number;
  onRestart: () => void;
}

/**
 * End-of-session summary (spec §3.6): accuracy, best run, newly passed levels, what to look at
 * again and the next review.
 */
export function SessionSummary({
  exitTo,
  title,
  startMastery,
  log,
  bestCombo,
  durationMs,
  onRestart,
}: Props) {
  const content = practiceContent();
  const learning = useLearning();
  const levelUps = learning
    ? [...learning.mastery.values()]
        .filter((m) => m.highestPassed > (startMastery.get(m.atomId)?.highestPassed ?? 0))
        .map((m) => ({ atom: content.atoms.get(m.atomId), level: m.highestPassed }))
        .filter((x) => x.atom !== undefined)
    : [];
  const dueTomorrow = learning?.forecast[1]?.due ?? 0;
  // One number (Joseph): questions right on the first try, out of the session's questions.
  // Re-asked items would double count, so they only show up in "best run".
  const firsts = log.filter((l) => !l.retry);
  const correct = firsts.filter((l) => l.outcome === 'correct').length;
  const accuracy = firsts.length > 0 ? correct / firsts.length : undefined;
  const missed = [...new Set(log.filter((l) => l.outcome !== 'correct').flatMap((l) => l.atoms))]
    .map((id) => content.atoms.get(id))
    .filter((a) => a !== undefined)
    .slice(0, 5);
  const minutes = Math.max(1, Math.round(durationMs / 60_000));
  const great = accuracy !== undefined && accuracy >= 0.8;

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 px-4 py-10 text-center">
      <Trophy
        className={great ? 'size-16 text-warning' : 'size-16 text-accent'}
        aria-hidden="true"
      />
      <div className="space-y-1">
        <h1 className="text-2xl font-bold">{great ? 'Great session!' : 'Session complete'}</h1>
        <p className="text-muted">{title}</p>
      </div>
      <div className="space-y-1">
        <Ring
          value={accuracy}
          size={112}
          label="Right first time"
          text={`${correct}/${firsts.length}`}
          className="mx-auto text-lg"
        />
        <p className="text-sm text-muted">right first time</p>
      </div>
      <div className="grid w-full grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl border bg-surface p-3">
          <p className="flex items-center justify-center gap-1 text-xl font-bold">
            <Flame className="size-5 text-warning" aria-hidden="true" />
            {bestCombo}
          </p>
          <p className="text-muted">best run</p>
        </div>
        <div className="rounded-xl border bg-surface p-3">
          <p className="flex items-center justify-center gap-1 text-xl font-bold">
            <Timer className="size-5 text-accent" aria-hidden="true" />
            {minutes}
          </p>
          <p className="text-muted">min</p>
        </div>
      </div>
      {levelUps.length > 0 && (
        <div className="w-full space-y-2 text-left">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-success">
            <TrendingUp className="size-4" aria-hidden="true" /> Level up!
          </p>
          <ul className="space-y-1">
            {levelUps.map(({ atom, level }) => (
              <li
                key={atom!.id}
                className="flex justify-between gap-2 rounded-lg border border-success/40 bg-success/10 px-3 py-2 text-sm"
              >
                <span>{atom!.title}</span>
                <span className="font-semibold text-success">
                  L{level} {LEVEL_NAMES[level]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {missed.length > 0 && (
        <div className="w-full space-y-2 text-left">
          <p className="text-sm font-medium text-muted">Look at these again</p>
          <ul className="space-y-1">
            {missed.map((a) => (
              <li key={a.id}>
                <Link
                  to={`/library/${a.id}`}
                  className="block rounded-lg border bg-surface px-3 py-2 text-sm hover:border-accent"
                >
                  {a.title}
                  {a.syntax && (
                    <span className="block font-mono text-xs text-muted">{a.syntax}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {dueTomorrow > 0 && (
        <p className="flex items-center gap-2 text-sm text-muted">
          <CalendarClock className="size-4" aria-hidden="true" />
          {dueTomorrow} {dueTomorrow === 1 ? 'question' : 'questions'} to review tomorrow
        </p>
      )}
      <div className="flex w-full flex-col gap-2">
        <Button className="h-12 rounded-xl text-base font-semibold" onClick={onRestart}>
          <RotateCcw aria-hidden="true" /> Practice again
        </Button>
        <Button variant="outline" className="h-12 rounded-xl" asChild>
          <Link to={exitTo}>Done</Link>
        </Button>
      </div>
    </div>
  );
}
