import { Lightbulb, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { gradeQuestion, makeVariant, type QuestionResult } from '@/core/content';
import { buildSession, requeue, type SessionItem } from '@/core/practice/session';
import { ACTIVITIES, SESSION_LENGTHS, type Activity } from '@/core/srs/config';
import { rateAnswer } from '@/core/srs/rating';
import { RichText } from '@/components/RichText';
import { Button } from '@/components/ui/button';
import { db, recordAttempt, useAttempts, type Attempt } from '@/data/db';
import { practiceContent, type PracticeQuestion } from '@/data/practice';
import { cn } from '@/lib/utils';
import { Feedback } from './Feedback';
import { ChoiceView } from './questions/ChoiceView';
import { FillBlankView } from './questions/FillBlankView';
import { MatchView } from './questions/MatchView';
import { OrderLinesView } from './questions/OrderLinesView';
import { TypeCommandView } from './questions/TypeCommandView';
import type { Draft, QuestionViewProps } from './questions/types';
import { SessionSummary, type SessionLogEntry } from './SessionSummary';
import { ProgressBar } from './ui';

/** Short instruction above each question type. */
const TYPE_LABEL: Record<PracticeQuestion['type'], string> = {
  mcq: 'Choose one',
  'multi-select': 'Choose all that apply',
  match: 'Match the pairs',
  'fill-blank': 'Fill the blank',
  'order-lines': 'Put the lines in order',
  'type-command': 'Type the command',
};

function QuestionView(props: QuestionViewProps) {
  const q = props.question;
  switch (q.type) {
    case 'mcq':
    case 'multi-select':
      return <ChoiceView {...props} question={q} />;
    case 'match':
      return <MatchView {...props} question={q} />;
    case 'fill-blank':
      return <FillBlankView {...props} question={q} />;
    case 'order-lines':
      return <OrderLinesView {...props} question={q} />;
    case 'type-command':
      return <TypeCommandView {...props} question={q} />;
  }
}

/** Session player (spec §7.2): one question at a time, full screen, Check → feedback. */
export function SessionPage() {
  const { topicId = '' } = useParams();
  const [search] = useSearchParams();
  const attempts = useAttempts();
  const [round, setRound] = useState(0);
  const content = practiceContent();
  const topic = content.topics.find((t) => t.id === topicId);
  const questions = content.byTopic.get(topicId) ?? [];
  const length = Number(search.get('n')) || SESSION_LENGTHS.activity;
  const atom = search.get('atom') ?? undefined;
  const activity = search.get('mode');
  const types = activity && activity in ACTIVITIES ? ACTIVITIES[activity as Activity] : undefined;

  if (!topic || questions.length === 0) {
    return (
      <div className="mx-auto max-w-md space-y-4 p-8 text-center">
        <p>There are no questions for this topic yet.</p>
        <Button asChild>
          <Link to="/practice">Back to topics</Link>
        </Button>
      </div>
    );
  }
  if (attempts === undefined) {
    return <p className="p-8 text-center text-muted">Loading…</p>;
  }
  return (
    <Player
      key={round}
      onRestart={() => setRound(round + 1)}
      topicTitle={topic.title}
      topicId={topicId}
      questions={questions}
      attempts={attempts}
      length={Math.min(Math.max(1, length), 50)}
      atom={atom}
      types={types}
    />
  );
}

interface PlayerProps {
  topicTitle: string;
  topicId: string;
  questions: PracticeQuestion[];
  attempts: Attempt[];
  length: number;
  atom?: string;
  types?: readonly string[];
  onRestart: () => void;
}

function Player({
  topicTitle,
  topicId,
  questions,
  attempts,
  length,
  atom,
  types,
  onRestart,
}: PlayerProps) {
  const navigate = useNavigate();
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 31));
  const [queue, setQueue] = useState<SessionItem[]>(() => {
    const seen = new Map<string, number>();
    for (const a of attempts) seen.set(a.questionId, (seen.get(a.questionId) ?? 0) + 1);
    return buildSession(
      questions.map((q) => ({
        id: q.id,
        type: q.type,
        level: q.level,
        atoms: q.atoms,
        seen: seen.get(q.id) ?? 0,
      })),
      { length, seed, atom, types },
    );
  });
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState<Draft>();
  const [result, setResult] = useState<QuestionResult>();
  const [hint, setHint] = useState(false);
  const [guessed, setGuessed] = useState(false);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [log, setLog] = useState<SessionLogEntry[]>([]);
  const [startedAt] = useState(() => Date.now());
  const [finishedAt, setFinishedAt] = useState(0);
  const shownAt = useRef(0);
  const attemptId = useRef<string | undefined>(undefined);

  const item = queue[index];
  const byId = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);
  const variant = useMemo(() => {
    const q = item ? byId.get(item.questionId) : undefined;
    return q ? makeVariant(q, item!.variant) : undefined;
  }, [item, byId]);
  const done = index >= queue.length;

  // The answer time of each question starts when it is shown.
  useEffect(() => {
    shownAt.current = Date.now();
  }, [index]);

  function check() {
    if (!variant || !draft || result) return;
    const q = variant.question;
    const r = gradeQuestion(q, draft.response);
    const assisted = draft.assisted || hint;
    const durationMs = Date.now() - shownAt.current;
    setResult(r);
    const nextCombo = r.outcome === 'correct' ? combo + 1 : 0;
    setCombo(nextCombo);
    setBestCombo(Math.max(bestCombo, nextCombo));
    setLog([...log, { questionId: q.id, outcome: r.outcome, atoms: q.atoms }]);
    if (r.outcome !== 'correct') setQueue(requeue(queue, index, seed));
    const attempt = {
      questionId: q.id,
      questionRev: q.rev,
      variantSeed: String(variant.seed),
      answeredAt: new Date().toISOString(),
      outcome: r.outcome,
      rating: rateAnswer({
        outcome: r.outcome,
        assisted,
        answerMode: draft.answerMode,
        durationMs,
      }),
      answerMode: draft.answerMode,
      hintsUsed: hint ? 1 : 0,
      guessed: false,
      durationMs,
      errorClass: r.command?.errorClass,
    };
    attemptId.current = undefined;
    void recordAttempt(attempt).then((id) => {
      attemptId.current = id;
    });
  }

  function markGuessed(value: boolean) {
    setGuessed(value);
    const id = attemptId.current;
    if (!id || !draft) return;
    // A guessed correct answer counts as assisted (spec §3.4).
    const rating = rateAnswer({
      outcome: 'correct',
      assisted: value || draft.assisted || hint,
      answerMode: draft.answerMode,
    });
    void db.attempts.update(id, { guessed: value, rating }).catch(() => undefined);
  }

  function next() {
    if (index + 1 >= queue.length) setFinishedAt(Date.now());
    setIndex(index + 1);
    setDraft(undefined);
    setResult(undefined);
    setHint(false);
    setGuessed(false);
    window.scrollTo({ top: 0 });
  }

  // Enter checks, then continues (spec §7.4). Terminals handle their own Enter.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Enter' || e.defaultPrevented) return;
      const t = e.target;
      if (t instanceof HTMLAnchorElement) return;
      if (t instanceof HTMLButtonElement) {
        // Footer buttons click themselves; on an answer option, Enter checks once ready.
        if (!t.closest('main') || result || !draft) return;
      } else if (t instanceof HTMLInputElement && t.type !== 'checkbox' && !result) return;
      e.preventDefault();
      if (result) next();
      else check();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (queue.length === 0) {
    return (
      <div className="mx-auto max-w-md space-y-4 p-8 text-center">
        <p>There are no questions for this yet.</p>
        <Button asChild>
          <Link to={`/practice/${topicId}`}>Back</Link>
        </Button>
      </div>
    );
  }
  if (done) {
    return (
      <SessionSummary
        topicId={topicId}
        topicTitle={topicTitle}
        log={log}
        bestCombo={bestCombo}
        durationMs={finishedAt - startedAt}
        onRestart={onRestart}
      />
    );
  }

  const q = variant!.question;
  const progress = log.length / Math.max(queue.length, 1);
  const typed = draft?.response.type === 'type-command' ? draft.response.input : undefined;

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="mx-auto flex w-full max-w-2xl items-center gap-3 px-4 pt-4 pb-2">
        <Button
          variant="ghost"
          size="icon"
          aria-label="End session"
          onClick={() => navigate(`/practice/${topicId}`)}
        >
          <X className="size-6" />
        </Button>
        <ProgressBar value={progress} label={`${topicTitle}: question ${index + 1}`} />
        <span className="w-12 text-right text-sm text-muted tabular-nums">
          {Math.min(index + 1, queue.length)}/{queue.length}
        </span>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 space-y-5 px-4 pt-4 pb-8">
        <div className="space-y-2">
          <p className="text-sm font-semibold tracking-wide text-accent uppercase">
            {item!.relearn
              ? 'Try again'
              : q.type === 'multi-select'
                ? `Choose ${q.selectCount}`
                : TYPE_LABEL[q.type]}
          </p>
          <h1 className="text-xl leading-snug font-semibold md:text-2xl">{q.stem}</h1>
        </div>
        <QuestionView
          key={`${index}`}
          question={q}
          seed={variant!.seed}
          result={result}
          onDraft={setDraft}
          onSubmit={check}
        />
        {hint && q.hint && (
          <p className="flex items-start gap-2 rounded-lg bg-warning/10 p-3 text-sm">
            <Lightbulb className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
            <span>
              <RichText text={q.hint.en} />
            </span>
          </p>
        )}
      </main>

      <footer className="sticky bottom-0 z-10">
        {result ? (
          <Feedback
            question={q}
            result={result}
            typed={typed}
            combo={combo}
            seed={variant!.seed}
            guessed={guessed}
            onGuessed={draft?.answerMode === 'choice' ? markGuessed : undefined}
            onContinue={next}
          />
        ) : (
          <div className="border-t bg-surface">
            <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {q.hint && !hint && (
                <Button variant="outline" onClick={() => setHint(true)} className="h-12 rounded-xl">
                  <Lightbulb aria-hidden="true" /> Hint
                </Button>
              )}
              <Button
                onClick={check}
                disabled={!draft}
                className={cn(
                  'ml-auto h-12 min-w-36 rounded-xl text-base font-semibold',
                  !draft && 'opacity-40',
                )}
              >
                Check
              </Button>
            </div>
          </div>
        )}
      </footer>
    </div>
  );
}
