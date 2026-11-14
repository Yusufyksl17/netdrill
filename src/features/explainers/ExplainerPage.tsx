import { ArrowLeft, ArrowRight, Check as CheckIcon, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { RichText } from '@/components/RichText';
import { cn } from '@/lib/utils';
import { PromptLine, ProgressBar, TerminalBox } from '@/features/practice/ui';
import { DrBdrPicture } from './DrBdrScene';
import { findExplainer, type AnyStep, type Explainer, type PacketLike } from './explainers';
import { NeighborPicture } from './NeighborPicture';
import { StpLegend, StpPicture } from './StpPicture';

/**
 * Explainer player (D-P9-01): full screen like a session. One step at a time, Back / Next
 * (also the arrow keys), and a quick check at the end.
 */
export function ExplainerPage() {
  const { explainerId = '' } = useParams();
  const explainer = findExplainer(explainerId);
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  // The answer to the quick check, remembered with its step so it resets on another step.
  const [answer, setAnswer] = useState<{ step: number; option: number }>();
  const picked = answer?.step === index ? answer.option : undefined;

  const count = explainer?.steps.length ?? 0;
  const go = (to: number) => {
    if (to < 0 || to >= count) return;
    setIndex(to);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea')) return;
      const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (delta === 0) return;
      setIndex((i) => Math.max(0, Math.min(count - 1, i + delta)));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [count]);

  if (!explainer) {
    return (
      <main className="mx-auto max-w-md space-y-4 p-6">
        <p className="text-muted">Explainer not found.</p>
        <Link to="/practice" className="text-accent underline">
          Topics
        </Link>
      </main>
    );
  }

  const exitTo = `/practice/${explainer.topicId}`;
  const step = explainer.steps[index]!;
  const last = index === count - 1;
  const checked = step.check !== undefined && picked !== undefined;
  const picture = renderPicture(explainer, index, checked);
  const canGoOn = !step.check || checked;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-2xl items-center gap-3 px-4 pt-4">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Close explainer"
          onClick={() => navigate(exitTo)}
        >
          <X className="size-6" />
        </Button>
        <ProgressBar value={(index + 1) / count} label={`${explainer.title}: step ${index + 1}`} />
        <span className="w-12 text-right text-sm text-muted tabular-nums">
          {index + 1}/{count}
        </span>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 space-y-4 px-4 pt-4 pb-8">
        <p className="text-sm font-semibold tracking-wide text-accent uppercase">
          {explainer.title}
        </p>
        {/* Key on the step so the packet animations start over on every step. */}
        {picture}
        <div aria-live="polite" className="space-y-3">
          <h1 className="text-xl leading-snug font-semibold">{step.title}</h1>
          <p className="text-[17px] leading-relaxed text-text">
            <RichText text={step.text} />
          </p>
          {step.rule && (
            <p className="rounded-xl border-l-4 border-accent bg-accent/10 px-4 py-3 text-base font-semibold text-text">
              <RichText text={step.rule} />
            </p>
          )}
          {step.command && (
            <TerminalBox>
              <PromptLine prompt={step.command.prompt}>{step.command.line}</PromptLine>
            </TerminalBox>
          )}
          {step.check && (
            <QuickCheck
              check={step.check}
              picked={picked}
              onPick={(option) => setAnswer({ step: index, option })}
            />
          )}
        </div>
      </main>

      <footer className="sticky bottom-0 z-10 border-t bg-bg/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3">
          <Button
            variant="outline"
            onClick={() => go(index - 1)}
            disabled={index === 0}
            className="h-12 rounded-xl text-base"
          >
            <ArrowLeft aria-hidden="true" /> Back
          </Button>
          {last ? (
            <Button
              onClick={() => navigate(exitTo)}
              disabled={!canGoOn}
              className="ml-auto h-12 min-w-28 rounded-xl text-base font-semibold"
            >
              Done
            </Button>
          ) : (
            <Button
              onClick={() => go(index + 1)}
              disabled={!canGoOn}
              className="ml-auto h-12 min-w-28 rounded-xl text-base font-semibold"
            >
              Next <ArrowRight aria-hidden="true" />
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}

/** The step's picture (the revealed one once the quick check is answered) and its key. */
function renderPicture(explainer: Explainer, index: number, checked: boolean) {
  const reveal = <S,>(step: { scene: S; check?: { reveal?: (s: S) => S } }): S =>
    checked && step.check?.reveal ? step.check.reveal(step.scene) : step.scene;
  // Keyed on the step so the packet animations start over on every step.
  switch (explainer.kind) {
    case 'dr-bdr': {
      const scene = reveal(explainer.steps[index]!);
      return (
        <div key={index} className="space-y-3">
          <DrBdrPicture scene={scene} />
          <PacketLegend packets={scene.packets} />
        </div>
      );
    }
    case 'stp': {
      const scene = reveal(explainer.steps[index]!);
      return (
        <div key={index} className="space-y-3">
          <StpPicture scene={scene} />
          <PacketLegend packets={scene.packets} />
          <StpLegend scene={scene} />
        </div>
      );
    }
    case 'neighbor': {
      const scene = reveal(explainer.steps[index]!);
      return (
        <div key={index} className="space-y-3">
          <NeighborPicture scene={scene} />
          <PacketLegend packets={scene.packets} />
        </div>
      );
    }
  }
}

/** What the moving dots are, in words (also for reduced motion, where they don't move). */
function PacketLegend({ packets }: { packets?: PacketLike[] }) {
  // One chip per label; its colour is the colour of the first packet with that label.
  const labels = new Map<string, boolean>();
  for (const p of packets ?? []) if (!labels.has(p.label)) labels.set(p.label, !!p.late);
  if (labels.size === 0) return null;
  return (
    <ul className="flex flex-wrap justify-center gap-2 text-xs" aria-label="Packets">
      {[...labels].map(([text, late]) => (
        <li
          key={text}
          className="flex items-center gap-1.5 rounded-full border bg-surface px-2.5 py-1"
        >
          <span
            aria-hidden="true"
            className={cn('size-2.5 rounded-full', late ? 'bg-warning' : 'bg-accent')}
          />
          <span className="font-mono">{text}</span>
        </li>
      ))}
    </ul>
  );
}

function QuickCheck({
  check,
  picked,
  onPick,
}: {
  check: NonNullable<AnyStep['check']>;
  picked: number | undefined;
  onPick: (i: number) => void;
}) {
  const done = picked !== undefined;
  const right = picked === check.answer;
  return (
    <div className="space-y-3">
      <p className="font-semibold">{check.question}</p>
      <div role="group" aria-label="Options" className="grid grid-cols-3 gap-2">
        {check.options.map((o, i) => (
          <button
            key={o}
            type="button"
            disabled={done}
            onClick={() => onPick(i)}
            className={cn(
              'rounded-xl border-2 border-b-4 bg-surface px-3 py-3 font-semibold transition-colors duration-150 enabled:hover:border-accent',
              done && i === check.answer && 'border-success text-success',
              done && i === picked && !right && 'border-danger text-danger',
              done && i !== check.answer && i !== picked && 'opacity-50',
            )}
          >
            {o}
          </button>
        ))}
      </div>
      {done && (
        <p
          className={cn(
            'flex items-start gap-2 rounded-xl p-3 text-sm',
            right ? 'bg-success/10' : 'bg-danger/10',
          )}
        >
          {right ? (
            <CheckIcon className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
          ) : (
            <X className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
          )}
          <span>
            <span className="font-semibold">{right ? 'Right. ' : 'Not quite. '}</span>
            {check.explanation}
          </span>
        </p>
      )}
    </div>
  );
}
