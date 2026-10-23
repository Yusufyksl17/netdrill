import { Check } from 'lucide-react';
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
