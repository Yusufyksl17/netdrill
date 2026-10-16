import { Flame, RotateCcw, Timer, Trophy } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { practiceContent } from '@/data/practice';
import { Ring } from './ui';

export interface SessionLogEntry {
  questionId: string;
  outcome: 'correct' | 'partial' | 'incorrect';
  atoms: string[];
}

interface Props {
  topicId: string;
  topicTitle: string;
  log: SessionLogEntry[];
  bestCombo: number;
  durationMs: number;
  onRestart: () => void;
}

/** End-of-session summary (spec §3.6): accuracy, best run, what to look at again. */
export function SessionSummary({
  topicId,
  topicTitle,
  log,
  bestCombo,
  durationMs,
  onRestart,
}: Props) {
  const content = practiceContent();
  const correct = log.filter((l) => l.outcome === 'correct').length;
  const accuracy = log.length > 0 ? correct / log.length : undefined;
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
        <p className="text-muted">{topicTitle}</p>
      </div>
      <Ring value={accuracy} size={112} label="Accuracy" className="text-lg" />
      <div className="grid w-full grid-cols-3 gap-3 text-sm">
        <div className="rounded-xl border bg-surface p-3">
          <p className="text-xl font-bold">
            {correct}/{log.length}
          </p>
          <p className="text-muted">correct</p>
        </div>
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
      <div className="flex w-full flex-col gap-2">
        <Button className="h-12 rounded-xl text-base font-semibold" onClick={onRestart}>
          <RotateCcw aria-hidden="true" /> Practice again
        </Button>
        <Button variant="outline" className="h-12 rounded-xl" asChild>
          <Link to={`/practice/${topicId}`}>Done</Link>
        </Button>
      </div>
    </div>
  );
}
