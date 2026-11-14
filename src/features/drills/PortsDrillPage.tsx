import { RotateCcw, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  buildRound,
  CARDS,
  deckState,
  KNEW,
  MISSED,
  requeueMissed,
  type DeckState,
  type FlashCard,
} from '@/core/drills/ports';
import { addPortReview, loadPortReviews } from '@/data/drills';
import { cn } from '@/lib/utils';
import { ProgressBar } from '@/features/practice/ui';

/** A missed card comes back at most this often in one round. */
const MAX_RETRIES = 2;

/**
 * Port flash cards (D-P9-03): tap to flip, then "I knew it" / "I didn't". Missed cards come back
 * a few cards later; the first answer of each card in a round goes to spaced repetition.
 */
export function PortsDrillPage() {
  const navigate = useNavigate();
  const [loaded, setLoaded] = useState<{ deck: DeckState; cards: FlashCard[]; round: number }>();
  const [round, setRound] = useState(0);

  useEffect(() => {
    void loadPortReviews().then((r) => {
      const deck = deckState(r);
      setLoaded({ deck, cards: buildRound(deck, Date.now() % 1_000_000_007), round });
    });
  }, [round]);

  if (!loaded || loaded.round !== round) {
    return <p className="p-8 text-center text-muted">Loading…</p>;
  }
  return (
    <Deck
      key={round}
      cards={loaded.cards}
      deck={loaded.deck}
      onExit={() => navigate('/practice')}
      onAgain={() => setRound((r) => r + 1)}
    />
  );
}

function Deck({
  cards,
  deck,
  onExit,
  onAgain,
}: {
  cards: FlashCard[];
  deck: DeckState;
  onExit: () => void;
  onAgain: () => void;
}) {
  const [queue, setQueue] = useState(cards);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [answered, setAnswered] = useState<Record<string, number>>({});
  const [knew, setKnew] = useState(0);
  const done = index >= queue.length;
  const card = queue[Math.min(index, queue.length - 1)];
  const learnt = CARDS.length - deck.fresh.length;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (done) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        setFlipped(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [done]);

  const grade = (ok: boolean) => {
    if (!card) return;
    const tries = answered[card.id];
    if (tries === undefined) {
      void addPortReview({
        questionId: card.id,
        answeredAt: new Date().toISOString(),
        rating: ok ? KNEW : MISSED,
      });
      if (ok) setKnew((k) => k + 1);
    }
    setAnswered({ ...answered, [card.id]: (tries ?? -1) + 1 });
    if (!ok && (tries ?? 0) < MAX_RETRIES) setQueue(requeueMissed(queue, index));
    setFlipped(false);
    setIndex(index + 1);
  };

  if (done || !card) {
    const firstTry = Object.keys(answered).length;
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 px-4 text-center">
        <p className="text-sm font-semibold tracking-wide text-accent uppercase">Port numbers</p>
        <h1 className="text-5xl font-bold tabular-nums">
          {knew}/{firstTry}
        </h1>
        <p className="text-lg">known on the first try</p>
        <p className="text-sm text-muted">
          {learnt} of {CARDS.length} cards started. Cards you knew come back in a few days, missed
          ones tomorrow.
        </p>
        <div className="grid w-full gap-2">
          <Button onClick={onAgain} className="h-12 rounded-xl text-base font-semibold">
            <RotateCcw aria-hidden="true" /> Keep going
          </Button>
          <Button variant="ghost" onClick={onExit} className="h-12 rounded-xl text-base">
            Done
          </Button>
        </div>
      </main>
    );
  }

  const { port, direction } = card;
  const front = direction === 'to-port' ? port.name : `Port ${port.port}`;
  const ask = direction === 'to-port' ? 'Which port?' : 'Which service?';
  const back = direction === 'to-port' ? port.port : port.name;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-2xl items-center gap-3 px-4 pt-4">
        <Button variant="ghost" size="icon" aria-label="End drill" onClick={onExit}>
          <X className="size-6" />
        </Button>
        <ProgressBar value={index / queue.length} label={`Port cards: card ${index + 1}`} />
        <span className="w-14 text-right text-sm text-muted tabular-nums">
          {index + 1}/{queue.length}
        </span>
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-8">
        <button
          type="button"
          onClick={() => setFlipped(true)}
          aria-label={flipped ? `${front}: ${back}` : `${front}. ${ask} Tap to show the answer`}
          className={cn(
            'flex min-h-72 flex-col items-center justify-center gap-3 rounded-3xl border-2 border-b-4 p-6 text-center transition-colors duration-200',
            flipped ? 'border-accent bg-accent/10' : 'bg-surface hover:border-accent',
          )}
        >
          <span className="text-sm font-semibold tracking-wide text-accent uppercase">{ask}</span>
          <span className="text-3xl font-bold">{front}</span>
          {flipped ? (
            <span aria-live="polite" className="space-y-1">
              <span className="block font-mono text-4xl font-bold text-accent">{back}</span>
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
        <div className="mx-auto grid max-w-md grid-cols-2 gap-3 px-4 py-3">
          {flipped ? (
            <>
              <Button
                variant="outline"
                onClick={() => grade(false)}
                className="h-12 rounded-xl border-danger text-base font-semibold text-danger"
              >
                I didn&apos;t know
              </Button>
              <Button
                onClick={() => grade(true)}
                className="h-12 rounded-xl text-base font-semibold"
              >
                I knew it
              </Button>
            </>
          ) : (
            <Button
              onClick={() => setFlipped(true)}
              className="col-span-2 h-12 rounded-xl text-base font-semibold"
            >
              Show answer
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}
