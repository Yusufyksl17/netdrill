import { Check, ChevronDown } from 'lucide-react';
import { Link } from 'react-router';
import type { CommandAtom } from '@/core/content';
import { LEVEL_NAMES, PASS_POINTS, type Level } from '@/core/srs/config';
import type { AtomMastery, LevelProgress } from '@/core/srs/mastery';
import { cn } from '@/lib/utils';

/** What the learner does at each level, in two words. */
const LEVEL_TASK: Record<Level, string> = {
  1: 'choose it',
  2: 'build it',
  3: 'type it',
  4: 'configure it',
  5: 'find the fault',
};

type StepState = 'done' | 'almost' | 'started' | 'todo';

function stepState(l: LevelProgress): StepState {
  if (l.passed) return 'done';
  if (l.points >= PASS_POINTS) return 'almost';
  return l.points > 0 ? 'started' : 'todo';
}

/** One pip per level the command has questions for: filled when passed, half when started. */
export function LevelPips({ mastery }: { mastery: AtomMastery | undefined }) {
  return (
    <span className="flex gap-1" aria-hidden="true">
      {(mastery?.levels ?? []).map((l) => {
        const state = stepState(l);
        return (
          <span
            key={l.level}
            className={cn(
              'h-2 w-4 rounded-full',
              state === 'done' ? 'bg-success' : state === 'todo' ? 'bg-border' : 'bg-accent/50',
            )}
          />
        );
      })}
    </span>
  );
}

/**
 * The step the learner is working on: the highest one with a correct answer without help.
 * Shown instead of a percentage, which stays tiny for days (Joseph, Phase 4 check).
 */
function currentLevel(m: AtomMastery): Level | undefined {
  return m.levels.filter((l) => l.points > 0 || l.passed).at(-1)?.level;
}

/**
 * One status per command: "Mastered", "Known" (a fact: it has no Recall level), the step being
 * worked on ("Assemble") or "New".
 */
export function LevelLabel({ mastery: m, fact = false }: { mastery: AtomMastery; fact?: boolean }) {
  if (m.mastered) return <span className="font-semibold text-success">Mastered</span>;
  if (fact && m.levels.every((l) => l.passed)) {
    return <span className="font-semibold text-success">Known</span>;
  }
  const level = currentLevel(m);
  if (level === undefined) return <span className="text-muted">New</span>;
  return <span>{LEVEL_NAMES[level]}</span>;
}

/**
 * Why a command is where it is (spec §6.3: tap → breakdown), kept short (Joseph, 2026-10-18):
 * the steps with what you do and a mark, and one line on how to move up. No points.
 */
export function MasteryBreakdown({ mastery }: { mastery: AtomMastery }) {
  return (
    <div className="space-y-3 text-sm">
      <ul className="space-y-1.5">
        {mastery.levels.map((l) => {
          const state = stepState(l);
          return (
            <li key={l.level} className="flex items-center gap-2">
              <span
                className={cn(
                  'flex size-5 shrink-0 items-center justify-center rounded-full border-2',
                  state === 'done' && 'border-success bg-success text-white',
                  (state === 'started' || state === 'almost') && 'border-accent bg-accent/30',
                  state === 'todo' && 'border-border',
                )}
                aria-hidden="true"
              >
                {state === 'done' && <Check className="size-3" />}
              </span>
              <span>
                <span className="font-medium">{LEVEL_NAMES[l.level]}</span>{' '}
                <span className="text-muted">· {LEVEL_TASK[l.level]}</span>
              </span>
              <span
                className={cn('ml-auto text-xs', state === 'done' ? 'text-success' : 'text-muted')}
              >
                {state === 'done'
                  ? 'Done'
                  : state === 'almost'
                    ? 'Review once more'
                    : state === 'started'
                      ? 'In progress'
                      : ''}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted">
        Move up by answering right on different days, without hints. Typing counts most.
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
