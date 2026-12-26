import { RotateCcw, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { buildRound, PORTS, type Port } from '@/core/drills/ports';
import { cn } from '@/lib/utils';
import { ProgressBar } from '@/features/practice/ui';

/**
 * Port flash cards (D-P9-14): every port once per round in a random order. Show answer, then
 * Next. When the round ends, "Shuffle and go again" starts the same cards in a new order.
 */
export function PortsDrillPage() {
  const navigate = useNavigate();
  const [round, setRound] = useState(() => ({ n: 0, cards: buildRound(seedOf(0)) }));

  return (
    <Deck
      key={round.n}
      cards={round.cards}
      onExit={() => navigate('/practice')}
      onAgain={() =>
        setRound((r) => ({ n: r.n + 1, cards: buildRound(seedOf(r.n + 1), r.cards.at(-1)) }))
      }
    />
  );
}

function seedOf(n: number): number {
  return (Date.now() + n * 7919) % 1_000_000_007;
}

function Deck({
  cards,
  onExit,
  onAgain,
}: {
  cards: Port[];
  onExit: () => void;
  onAgain: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(false);
  const done = index >= cards.length;
  const port = cards[Math.min(index, cards.length - 1)];

  const next = () => {
    setShown(false);
    setIndex((i) => i + 1);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (done || (e.key !== ' ' && e.key !== 'Enter')) return;
      if (e.target instanceof HTMLButtonElement) return; // the button handles its own key
      e.preventDefault();
      if (shown) next();
      else setShown(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [done, shown]);

  if (done || !port) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 px-4 text-center">
        <p className="text-sm font-semibold tracking-wide text-accent uppercase">Port numbers</p>
        <h1 className="text-5xl font-bold tabular-nums">
          {cards.length}/{PORTS.length}
        </h1>
        <p className="text-lg">Round done</p>
        <p className="text-sm text-muted">Same cards next round, in a new order.</p>
        <div className="grid w-full gap-2">
          <Button onClick={onAgain} className="h-12 rounded-xl text-base font-semibold">
            <RotateCcw aria-hidden="true" /> Shuffle and go again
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
        <ProgressBar value={index / cards.length} label={`Port cards: card ${index + 1}`} />
        <span className="w-14 text-right text-sm text-muted tabular-nums">
          {index + 1}/{cards.length}
        </span>
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-8">
        <button
          type="button"
          onClick={() => setShown(true)}
          aria-label={
            shown
              ? `${port.name}: ${port.port}`
              : `${port.name}. Which port? Tap to show the answer`
          }
          className={cn(
            'flex min-h-72 flex-col items-center justify-center gap-3 rounded-3xl border-2 border-b-4 p-6 text-center transition-colors duration-200',
            shown ? 'border-accent bg-accent/10' : 'bg-surface hover:border-accent',
          )}
        >
          <span className="text-sm font-semibold tracking-wide text-accent uppercase">
            Which port?
          </span>
          <span className="text-3xl font-bold">{port.name}</span>
          {shown ? (
            <span aria-live="polite" className="space-y-1">
              <span className="block font-mono text-4xl font-bold text-accent">{port.port}</span>
              <span className="block text-base">
                {port.transport} · {port.what}
              </span>
            </span>
          ) : (
            <span className="text-sm text-muted">Tap to flip</span>
          )}
        </button>
      </main>
      <footer className="sticky bottom-0 z-10 border-t bg-bg/95 backdrop-blur">
        <div className="mx-auto grid max-w-md px-4 py-3">
          {shown ? (
            <Button onClick={next} className="h-12 rounded-xl text-base font-semibold">
              Next
            </Button>
          ) : (
            <Button
              onClick={() => setShown(true)}
              className="h-12 rounded-xl text-base font-semibold"
            >
              Show answer
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}
