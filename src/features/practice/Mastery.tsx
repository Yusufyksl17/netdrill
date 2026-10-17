import { Check, ChevronDown } from 'lucide-react';
import { Link } from 'react-router';
import type { CommandAtom } from '@/core/content';
import {
  ANSWER_MODE_WEIGHT,
  LEVEL_NAMES,
  LEVELS,
  MASTERED_LEVEL,
  PASS_POINTS,
  type Level,
} from '@/core/srs/config';
import type { AtomMastery, LevelProgress } from '@/core/srs/mastery';
import { cn } from '@/lib/utils';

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
  if (l.points === 0) return 'Not started';
  if (l.points >= PASS_POINTS) return 'Almost: review it once more';
  return `${l.points.toFixed(1)} of ${PASS_POINTS} points`;
}

/**
 * The level the learner is working on: the highest one with a correct answer without help.
 * Shown instead of a percentage, which stays tiny for days (Joseph, Phase 4 check).
 */
function currentLevel(m: AtomMastery): Level | undefined {
  return m.levels.filter((l) => l.points > 0 || l.passed).at(-1)?.level;
}

/**
 * "Mastered", "Level 2 · Assemble" or "New". A fact has no Recall level, so it is "Known" once
 * its levels are passed.
 */
export function LevelLabel({ mastery: m, fact = false }: { mastery: AtomMastery; fact?: boolean }) {
  if (m.mastered) return <span className="font-semibold text-success">Mastered</span>;
  if (fact && m.levels.every((l) => l.passed)) {
    return <span className="font-semibold text-success">Known</span>;
  }
  const level = currentLevel(m);
  if (level === undefined) return <span className="text-muted">New</span>;
  return (
    <span>
      Level {level} <span className="text-muted">· {LEVEL_NAMES[level]}</span>
    </span>
  );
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
              {l.passed ? <Check className="size-3" aria-hidden="true" /> : l.level}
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
        A level is passed with {PASS_POINTS} points: correct answers on different days, without
        hints. One day typing = {ANSWER_MODE_WEIGHT.typed} point, tokens {ANSWER_MODE_WEIGHT.tokens}
        , fill or order {ANSWER_MODE_WEIGHT.ordered}, choice {ANSWER_MODE_WEIGHT.choice}. Recall
        (Level {MASTERED_LEVEL}) passed = mastered.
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
                <span className="text-sm">
                  <LevelLabel mastery={m} fact={atom.kind === 'fact'} />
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
