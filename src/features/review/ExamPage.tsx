import { ChevronLeft, Clock, Timer, X } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useSettings } from '@/app/settings';
import { gradeQuestion, makeVariant, type QuestionResult } from '@/core/content';
import { buildExam, type SessionItem } from '@/core/practice/session';
import { EXAM } from '@/core/srs/config';
import { rateAnswer } from '@/core/srs/rating';
import { Button } from '@/components/ui/button';
import { pauseSync } from '@/data/account';
import { recordAttempt } from '@/data/db';
import { examQuestions, practiceContent } from '@/data/practice';
import { cn } from '@/lib/utils';
import { Feedback } from '@/features/practice/Feedback';
import { dontKnowResult, TYPE_LABEL } from '@/features/practice/questionMeta';
import { QuestionView } from '@/features/practice/SessionPage';
import type { Draft } from '@/features/practice/questions/types';
import { ProgressBar, Ring } from '@/features/practice/ui';

type Scope = 'studied' | 'all';

/** One exam answer: graded silently when the learner moves on (spec §7.2: no feedback yet). */
interface Answer {
  result: QuestionResult;
  typed?: string;
}

/**
 * Exam mode (spec §7.2, D-P8-04): mixed and timed, no going back, no feedback until the end,
 * then a full review.
 */
export function ExamPage() {
  const settings = useSettings();
  const [scope, setScope] = useState<Scope>(settings.studiedTopics.length > 0 ? 'studied' : 'all');
  const [exam, setExam] = useState<{ items: SessionItem[]; key: number }>();
  const content = practiceContent();
  const pool = examQuestions(
    content,
    scope === 'studied' ? settings.studiedTopics : [],
    EXAM.types,
  );

  if (exam) {
    return <ExamPlayer key={exam.key} items={exam.items} onRestart={() => setExam(undefined)} />;
  }

  const start = () => {
    const seed = Math.floor(Math.random() * 2 ** 31);
    const items = buildExam(
      pool.map((q) => ({ id: q.id, type: q.type, topicId: q.topicId })),
      { length: EXAM.length, seed },
    );
    setExam({ items, key: seed });
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-4 pt-6 pb-8">
      <Button variant="ghost" size="icon" asChild aria-label="Back">
        <Link to="/review">
          <ChevronLeft className="size-6" />
        </Link>
      </Button>
      <div className="space-y-2">
        <Timer className="size-10 text-accent" aria-hidden="true" />
        <h1 className="text-2xl font-semibold tracking-tight">Exam mode</h1>
        <p className="text-muted">Like the real exam: no hints, no going back.</p>
      </div>
      <ul className="space-y-2 rounded-2xl border-2 bg-surface p-4">
        <li>
          <span className="font-semibold">{EXAM.length}</span> questions
        </li>
        <li>
          <span className="font-semibold">{EXAM.minutes}</span> minutes
        </li>
        <li>No going back to a question</li>
        <li>Results and answers at the end</li>
      </ul>
      {settings.studiedTopics.length > 0 && (
        <div role="group" aria-label="Topics" className="flex gap-2">
          {(
            [
              ['studied', 'Topics I studied'],
              ['all', 'All topics'],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              size="sm"
              variant={scope === value ? 'default' : 'outline'}
              aria-pressed={scope === value}
              onClick={() => setScope(value)}
              className="rounded-full"
            >
              {label}
            </Button>
          ))}
        </div>
      )}
      {pool.length < 5 ? (
        <p className="text-sm text-muted">
          Not enough questions in these topics yet. Choose all topics.
        </p>
      ) : (
        <Button onClick={start} className="h-14 w-full rounded-2xl text-base font-semibold">
          Start exam
        </Button>
      )}
    </main>
  );
}

function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

type Phase = 'running' | 'done' | 'review';

function ExamPlayer({ items, onRestart }: { items: SessionItem[]; onRestart: () => void }) {
  const navigate = useNavigate();
  const content = practiceContent();
  const variants = useMemo(
    () =>
      items.flatMap((it) => {
        const q = content.questions.get(it.questionId);
        return q ? [makeVariant(q, it.variant)] : [];
      }),
    [items, content],
  );
  const [startedAt] = useState(() => Date.now());
  const [deadline] = useState(() => Date.now() + EXAM.minutes * 60_000);
  const [now, setNow] = useState(() => Date.now());
  const [phase, setPhase] = useState<Phase>('running');
  const [finishedAt, setFinishedAt] = useState(0);
  const [index, setIndex] = useState(0);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [answers, setAnswers] = useState<(Answer | undefined)[]>([]);
  const [draft, setDraft] = useState<Draft>();
  const [confirmEnd, setConfirmEnd] = useState(false);
  const shownAt = useRef(0);

  function finish() {
    setFinishedAt(Date.now());
    setPhase('done');
    window.scrollTo({ top: 0 });
  }

  // Sync waits while the exam runs, as in a practice session (spec §8.6).
  useEffect(() => {
    if (phase !== 'running') return;
    pauseSync(true);
    return () => pauseSync(false);
  }, [phase]);

  // The clock ticks each second. Time up: the question on screen and the rest stay unanswered.
  useEffect(() => {
    if (phase !== 'running') return;
    const t = setInterval(() => {
      const at = Date.now();
      setNow(at);
      if (at >= deadline) finish();
    }, 1000);
    return () => clearInterval(t);
  }, [phase, deadline]);
  const left = deadline - now;

  // The answer time of each question starts when it is shown.
  useEffect(() => {
    shownAt.current = Date.now();
  }, [index]);

  // Enter moves on once there is an answer (spec §7.4). Terminals handle their own Enter.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Enter' || e.defaultPrevented || phase !== 'running' || !draft) return;
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLAnchorElement) return;
      if (t instanceof HTMLButtonElement && !t.closest('main')) return;
      e.preventDefault();
      advance(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /** Grade and save the answer on screen (or skip it), then show the next question. */
  function advance(skip: boolean) {
    const v = variants[index];
    if (!v || phase !== 'running') return;
    if (!skip && draft) {
      const q = v.question;
      const result = gradeQuestion(q, draft.response, { topologies: content.topologies });
      const durationMs = Date.now() - shownAt.current;
      const typed = draft.response.type === 'type-command' ? draft.response.input : undefined;
      setAnswers((a) => {
        const next = [...a];
        next[index] = { result, typed };
        return next;
      });
      void recordAttempt({
        questionId: q.id,
        questionRev: q.rev,
        variantSeed: String(v.seed),
        answeredAt: new Date().toISOString(),
        outcome: result.outcome,
        rating: rateAnswer({
          outcome: result.outcome,
          // A retry after IOS rejected the command itself is not first-time recall (D-QA-09).
          assisted: draft.assisted || result.command?.recovered === 'answer',
          answerMode: draft.answerMode,
          durationMs,
        }),
        answerMode: draft.answerMode,
        hintsUsed: 0,
        guessed: false,
        durationMs,
        errorClass: result.command?.errorClass,
      });
    }
    setDraft(undefined);
    if (index + 1 >= variants.length) finish();
    else {
      setIndex(index + 1);
      window.scrollTo({ top: 0 });
    }
  }

  if (variants.length === 0) {
    return (
      <div className="mx-auto max-w-md space-y-4 p-8 text-center">
        <p>There are no questions for an exam yet.</p>
        <Button onClick={onRestart}>Back</Button>
      </div>
    );
  }

  const correct = answers.filter((a) => a?.result.outcome === 'correct').length;
  const shown = phase === 'review' ? reviewIndex : index;
  const current = variants[shown]!;
  // Answered or not, every question gets its marks in the review.
  const resultAt = (i: number): QuestionResult | undefined =>
    phase === 'running'
      ? answers[i]?.result
      : (answers[i]?.result ?? dontKnowResult(variants[i]!.question));

  // The results screen sits on top of the player, which stays mounted (hidden) under it: the
  // question views keep each answer the learner gave, so the review can show it (D-UX-12).
  let results: ReactNode = null;
  if (phase === 'done') {
    const byTopic = new Map<string, { right: number; total: number }>();
    variants.forEach((v, i) => {
      const t = byTopic.get(v.question.topicId) ?? { right: 0, total: 0 };
      t.total += 1;
      if (answers[i]?.result.outcome === 'correct') t.right += 1;
      byTopic.set(v.question.topicId, t);
    });
    const title = new Map(content.topics.map((t) => [t.id, t.title]));
    const order = new Map(content.topics.map((t) => [t.id, t.order]));
    results = (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center gap-6 px-4 pt-10 pb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Exam finished</h1>
        <Ring
          value={correct / variants.length}
          size={140}
          label="Correct answers"
          text={`${correct}/${variants.length}`}
        />
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <Clock className="size-4" aria-hidden="true" />
          {clock(Math.min(finishedAt, deadline) - startedAt)} of {EXAM.minutes}:00
        </p>
        <ul aria-label="By topic" className="w-full space-y-1">
          {[...byTopic]
            .sort((a, b) => (order.get(a[0]) ?? 0) - (order.get(b[0]) ?? 0))
            .map(([topic, t]) => (
              <li
                key={topic}
                className="flex items-center justify-between rounded-lg border bg-surface px-3 py-2 text-sm"
              >
                <span className="min-w-0 truncate">{title.get(topic) ?? topic}</span>
                <span
                  className={cn(
                    'ml-3 font-semibold tabular-nums',
                    t.right === t.total ? 'text-success' : t.right === 0 ? 'text-danger' : '',
                  )}
                >
                  {t.right}/{t.total}
                </span>
              </li>
            ))}
        </ul>
        <div className="flex w-full flex-col gap-2">
          <Button
            onClick={() => {
              setReviewIndex(0);
              setPhase('review');
            }}
            className="h-12 rounded-xl text-base font-semibold"
          >
            Review answers
          </Button>
          <Button variant="outline" onClick={onRestart} className="h-12 rounded-xl">
            New exam
          </Button>
          <Button variant="ghost" onClick={() => navigate('/review')} className="h-12 rounded-xl">
            Done
          </Button>
        </div>
      </main>
    );
  }

  const q = current.question;
  const lastReview = reviewIndex + 1 >= variants.length;
  return (
    <>
      {results}
      <div hidden={phase === 'done'} className="flex min-h-dvh flex-col bg-bg">
        <header className="mx-auto flex w-full max-w-2xl items-center gap-3 px-4 pt-4 pb-2">
          {phase === 'running' ? (
            <Button
              variant="ghost"
              size="icon"
              aria-label="End exam"
              onClick={() => setConfirmEnd(true)}
            >
              <X className="size-6" />
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Back to results"
              onClick={() => setPhase('done')}
            >
              <X className="size-6" />
            </Button>
          )}
          <ProgressBar
            value={(shown + (phase === 'review' ? 1 : 0)) / variants.length}
            label={`Exam: question ${shown + 1}`}
          />
          <span className="w-12 text-right text-sm text-muted tabular-nums">
            {shown + 1}/{variants.length}
          </span>
          {phase === 'running' && (
            <span
              aria-label="Time left"
              className={cn(
                'flex w-16 items-center justify-end gap-1 text-sm font-semibold tabular-nums',
                left < 5 * 60_000 ? 'text-warning' : 'text-muted',
              )}
            >
              <Clock className="size-4" aria-hidden="true" />
              {clock(left)}
            </span>
          )}
        </header>

        {confirmEnd && phase === 'running' && (
          <div
            role="alertdialog"
            aria-label="End the exam?"
            className="mx-auto w-full max-w-2xl px-4"
          >
            <div className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-warning bg-warning/10 p-3 text-sm">
              <p className="min-w-0 flex-1">End the exam? Questions not answered count as wrong.</p>
              <Button size="sm" variant="outline" onClick={() => setConfirmEnd(false)}>
                Keep going
              </Button>
              <Button size="sm" onClick={finish}>
                End exam
              </Button>
            </div>
          </div>
        )}

        <main
          className={cn(
            'mx-auto w-full flex-1 space-y-5 px-4 pt-4 pb-8',
            q.type === 'exhibit' ? 'max-w-6xl' : 'max-w-2xl',
          )}
        >
          <div className="space-y-2">
            <p className="text-sm font-semibold tracking-wide text-accent uppercase">
              {q.type === 'multi-select' ? `Choose ${q.selectCount}` : TYPE_LABEL[q.type]}
            </p>
            <h1 className="text-xl leading-snug font-semibold md:text-2xl">{q.stem}</h1>
          </div>
          {/* Answered questions stay mounted (hidden), so the review shows the learner's own
            answer with its marks. After the exam, a question with no saved answer (skipped, or
            on screen when time ran out) starts empty, so a half-made choice does not look like
            an answer. */}
          {variants.map((v, i) =>
            i <= index || phase !== 'running' ? (
              <div
                key={`${i}-${phase === 'running' || answers[i] ? 'kept' : 'empty'}`}
                hidden={phase === 'done' || i !== shown}
              >
                <QuestionView
                  question={v.question}
                  seed={v.seed}
                  result={resultAt(i)}
                  review={phase !== 'running'}
                  onDraft={i === index && phase === 'running' ? setDraft : () => undefined}
                  onSubmit={() => (i === index && draft ? advance(false) : undefined)}
                />
              </div>
            ) : null,
          )}
        </main>

        <footer className="sticky bottom-0 z-10">
          {phase === 'review' ? (
            <Feedback
              key={reviewIndex}
              question={q}
              result={resultAt(reviewIndex)!}
              typed={answers[reviewIndex]?.typed}
              combo={0}
              seed={current.seed}
              guessed={false}
              unanswered={answers[reviewIndex] === undefined}
              continueLabel={lastReview ? 'Back to results' : 'Next'}
              onContinue={() => {
                if (lastReview) setPhase('done');
                else {
                  setReviewIndex(reviewIndex + 1);
                  window.scrollTo({ top: 0 });
                }
              }}
            />
          ) : (
            <div className="border-t bg-surface">
              <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                <Button
                  variant="ghost"
                  onClick={() => advance(true)}
                  className="h-12 rounded-xl text-muted"
                >
                  Skip
                </Button>
                <Button
                  onClick={() => advance(false)}
                  disabled={!draft}
                  className={cn(
                    'ml-auto h-12 min-w-28 rounded-xl text-base font-semibold sm:min-w-36',
                    !draft && 'opacity-40',
                  )}
                >
                  {index + 1 >= variants.length ? 'Finish' : 'Next'}
                </Button>
              </div>
            </div>
          )}
        </footer>
      </div>
    </>
  );
}
