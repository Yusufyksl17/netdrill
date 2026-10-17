import { Check, ChevronDown, Lock } from 'lucide-react';
import { Link } from 'react-router';
import type { CommandAtom } from '@/core/content';
import {
  ANSWER_MODE_WEIGHT,
  LEVEL_NAMES,
  LEVELS,
  PASS_POINTS,
  PASS_RETRIEVABILITY,
} from '@/core/srs/config';
import type { AtomMastery, LevelProgress } from '@/core/srs/mastery';
import { cn } from '@/lib/utils';

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** One pip per ladder level: filled when passed, outlined when it has points. */
export function LevelPips({ mastery }: { mastery: AtomMastery | undefined }) {
  return (
    <span className="flex gap-1" aria-hidden="true">
      {LEVELS.map((level) => {
        const l = mastery?.levels.find((x) => x.level === level);
        return (
          <span
            key={level}
            className={cn(
              'h-2 w-4 rounded-full',
              !l
                ? 'bg-border/40'
                : l.passed
                  ? 'bg-success'
                  : l.points > 0
                    ? 'bg-accent/50'
                    : 'bg-border',
            )}
          />
        );
      })}
    </span>
  );
}

function levelText(l: LevelProgress): string {
  if (l.passed) return 'Passed';
  if (!l.unlocked && l.points === 0) return `Opens after a correct answer at L${l.level - 1}`;
  if (l.points >= PASS_POINTS) {
    return `Memory ${pct(l.memory ?? 0)}, needs ${pct(PASS_RETRIEVABILITY)}: review it to pass`;
  }
  const memory = l.memory !== undefined ? ` · memory ${pct(l.memory)}` : '';
  return `${l.points.toFixed(1)} / ${PASS_POINTS.toFixed(1)} points${memory}`;
}

/** Why an atom's mastery is what it is (spec §6.3: tap → breakdown). */
export function MasteryBreakdown({ mastery }: { mastery: AtomMastery }) {
  return (
    <div className="space-y-3 text-sm">
      <ul className="space-y-1.5">
        {mastery.levels.map((l) => (
          <li key={l.level} className="flex items-start gap-2">
            <span
              className={cn(
                'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
                l.passed ? 'bg-success text-white' : 'bg-border text-muted',
              )}
            >
              {l.passed ? (
                <Check className="size-3" aria-hidden="true" />
              ) : !l.unlocked && l.points === 0 ? (
                <Lock className="size-3" aria-hidden="true" />
              ) : (
                l.level
              )}
            </span>
            <span>
              <span className="font-medium">
                L{l.level} {LEVEL_NAMES[l.level]}
              </span>{' '}
              <span className="text-muted">· {levelText(l)}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">
        Mastery {pct(mastery.mastery)} = ({mastery.highestPassed} passed
        {mastery.next ? ` + ${mastery.partial.toFixed(2)} of L${mastery.next.level}` : ''}) / 5. A
        level passes with {PASS_POINTS} points from correct answers on different days, without help,
        and memory ≥ {pct(PASS_RETRIEVABILITY)}. Points per day: typed {ANSWER_MODE_WEIGHT.typed},
        tokens {ANSWER_MODE_WEIGHT.tokens}, fill / order {ANSWER_MODE_WEIGHT.ordered}, choice{' '}
        {ANSWER_MODE_WEIGHT.choice}.
      </p>
    </div>
  );
}

/** The atoms of a topic with their level pips; tap one to see its breakdown. */
export function AtomMasteryList({
  atoms,
  mastery,
}: {
  atoms: CommandAtom[];
  mastery: Map<string, AtomMastery>;
}) {
  return (
    <ul className="divide-y rounded-2xl border bg-surface">
      {atoms.map((atom) => {
        const m = mastery.get(atom.id)!;
        return (
          <li key={atom.id}>
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{atom.title}</span>
                  <LevelPips mastery={m} />
                </span>
                <span className="text-sm text-muted tabular-nums">
                  {m.mastered ? (
                    <span className="font-semibold text-success">Mastered</span>
                  ) : (
                    pct(m.mastery)
                  )}
                </span>
                <ChevronDown
                  className="size-4 text-muted transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="space-y-2 px-4 pb-4">
                <MasteryBreakdown mastery={m} />
                <Link to={`/library/${atom.id}`} className="text-sm text-accent hover:underline">
                  Open in Library
                </Link>
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}
