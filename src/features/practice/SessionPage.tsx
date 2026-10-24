import { CircleHelp, Lightbulb, RotateCcw, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { gradeQuestion, makeVariant, type CommandAtom, type QuestionResult } from '@/core/content';
import { prompt, type IosMode } from '@/core/engine';
import { useSettings } from '@/app/settings';
import {
  buildMistakes,
  buildReview,
  buildScenario,
  buildSession,
  requeue,
  type SessionItem,
} from '@/core/practice/session';
import { syntaxHint } from '@/core/practice/hint';
import {
  ACTIVITIES,
  DONT_KNOW,
  SESSION_LENGTHS,
  type Activity,
  type AnswerMode,
} from '@/core/srs/config';
import { rateAnswer } from '@/core/srs/rating';
import { RichText } from '@/components/RichText';
import { Button } from '@/components/ui/button';
import { pauseSync } from '@/data/account';
import { db, recordAttempt } from '@/data/db';
import {
  reviewCandidates,
  topicCandidates,
  useLearning,
  type LearningState,
} from '@/data/learning';
import { practiceContent, type PracticeQuestion } from '@/data/practice';
import { cn } from '@/lib/utils';
import { exampleHost } from './cli';
import { Feedback } from './Feedback';
import { ChoiceView } from './questions/ChoiceView';
import { ExhibitView } from './questions/ExhibitView';
import { FillBlankView } from './questions/FillBlankView';
import { InvestigateView } from './questions/InvestigateView';
import { LabView } from './questions/LabView';
import { MatchView } from './questions/MatchView';
import { OrderLinesView } from './questions/OrderLinesView';
import { TypeCommandView } from './questions/TypeCommandView';
import type { Draft, QuestionViewProps } from './questions/types';
import { SessionSummary, type SessionLogEntry } from './SessionSummary';
import { ProgressBar, PromptLine, TerminalBox } from './ui';

/** Short instruction above each question type. */
const TYPE_LABEL: Record<PracticeQuestion['type'], string> = {
  mcq: 'Choose one',
  'multi-select': 'Choose all that apply',
  match: 'Match the pairs',
  'fill-blank': 'Fill the blank',
  'order-lines': 'Put the lines in order',
  'type-command': 'Type the command',
  exhibit: 'Read the output',
  investigate: 'Investigate',
  'config-lab': 'Lab',
  'troubleshoot-lab': 'Fix the network',
};

const isLab = (q: PracticeQuestion) => q.type === 'config-lab' || q.type === 'troubleshoot-lab';

/** The answer mode a question is normally answered in (for an "I don't know" attempt). */
function defaultMode(q: PracticeQuestion): AnswerMode {
  if (q.type === 'type-command') return 'typed';
  if (q.type === 'fill-blank' || q.type === 'order-lines') return 'ordered';
  if (isLab(q)) return 'lab';
  return 'choice';
}

/**
 * "I don't know": an incorrect result with every part wrong, so each question screen shows its
 * right answer as it does after a wrong Check.
 */
function dontKnowResult(q: PracticeQuestion): QuestionResult {
  const keys =
    q.type === 'fill-blank'
      ? Object.keys(q.blanks)
      : q.type === 'exhibit' || q.type === 'investigate'
        ? q.items.map((i) => i.id)
        : q.type === 'config-lab' || q.type === 'troubleshoot-lab'
          ? [
              ...q.tasks.map((t) => t.id),
              ...(q.type === 'troubleshoot-lab' && q.rootCause ? [q.rootCause.id] : []),
            ]
          : [];
  return {
    outcome: 'incorrect',
    parts: keys.length > 0 ? Object.fromEntries(keys.map((k) => [k, 'incorrect'])) : undefined,
  };
}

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
    case 'exhibit':
      return <ExhibitView {...props} question={q} />;
    case 'investigate':
      return <InvestigateView {...props} question={q} />;
    case 'config-lab':
    case 'troubleshoot-lab':
      return <LabView {...props} question={q} />;
  }
}

/** Topic session: the Commands or Quiz activity, or one atom from the Library (D-P3-09). */
export function SessionPage() {
  const { topicId = '' } = useParams();
  const [search] = useSearchParams();
  const learning = useLearning();
  const settings = useSettings();
  const [round, setRound] = useState(0);
  const content = practiceContent();
  const topic = content.topics.find((t) => t.id === topicId);
  const questions = content.byTopic.get(topicId) ?? [];
  const requested = Number(search.get('n')) || settings.sessionLength;
  // A lab takes minutes: a Labs session is each of the topic's labs once (D-P7-06).
  const labCount = questions.filter(isLab).length;
  const length = Math.min(Math.max(1, search.get('mode') === 'labs' ? labCount : requested), 50);
  const atom = search.get('atom') ?? undefined;
  const activity = search.get('mode');
  const types = activity && activity in ACTIVITIES ? ACTIVITIES[activity as Activity] : undefined;

  if (!topic || questions.length === 0) {
    return <Empty text="There are no questions for this topic yet." to="/practice" />;
  }
  if (learning === undefined) {
    return <p className="p-8 text-center text-muted">Loading…</p>;
  }
  return (
    <Player
      key={round}
      onRestart={() => setRound(round + 1)}
      title={topic.title}
      exitTo={`/practice/${topicId}`}
      learning={learning}
      build={(seed) =>
        buildSession(topicCandidates(questions, learning), { length, seed, atom, types })
      }
    />
  );
}

/**
 * A scenario set (Joseph, 2026-10-23): one problem, its questions in a fixed order, so the
 * commands that look at it are compared back to back.
 */
export function ScenarioSessionPage() {
  const { scenarioId = '' } = useParams();
  const learning = useLearning();
  const [round, setRound] = useState(0);
  const scenario = practiceContent().scenarios.get(scenarioId);

  if (!scenario) return <Empty text="This scenario does not exist." to="/practice" />;
  if (learning === undefined) {
    return <p className="p-8 text-center text-muted">Loading…</p>;
  }
  return (
    <Player
      key={round}
      onRestart={() => setRound(round + 1)}
      title={scenario.title}
      banner={scenario.problem.en}
      exitTo={`/practice/${scenario.topicId}`}
      learning={learning}
      build={(seed) => buildScenario(scenario.steps, seed)}
    />
  );
}

/** Daily Review and the Mistakes queue (spec §3.6, §7.1 Review). */
export function ReviewSessionPage() {
  const [search] = useSearchParams();
  const learning = useLearning();
  const [round, setRound] = useState(0);
  const content = practiceContent();
  const kindParam = search.get('kind');
  const kind = kindParam === 'mistakes' || kindParam === 'dontknow' ? kindParam : 'daily';
  const activity = search.get('mode');
  const types = activity && activity in ACTIVITIES ? ACTIVITIES[activity as Activity] : undefined;

  if (learning === undefined) {
    return <p className="p-8 text-center text-muted">Loading…</p>;
  }
  return (
    <Player
      key={round}
      onRestart={() => setRound(round + 1)}
      title={kind === 'mistakes' ? 'Mistakes' : kind === 'dontknow' ? 'Don’t know' : 'Daily Review'}
      exitTo="/review"
      learning={learning}
      emptyText={
        kind === 'mistakes'
          ? 'No mistakes to fix. Nice!'
          : kind === 'dontknow'
            ? 'Nothing here. You know them all!'
            : 'All done for today. Come back tomorrow!'
      }
      build={(seed) =>
        kind !== 'daily'
          ? buildMistakes(
              (kind === 'mistakes' ? learning.mistakes : learning.dontKnow).filter(
                (q) => !types || (types as readonly string[]).includes(q.type),
              ),
              { length: SESSION_LENGTHS.standard, seed },
            )
          : buildReview(reviewCandidates(content, learning, types), {
              length: SESSION_LENGTHS.standard,
              seed,
              newLimit: learning.newLeft,
            })
      }
    />
  );
}

function Empty({ text, to }: { text: string; to: string }) {
  return (
    <div className="mx-auto max-w-md space-y-4 p-8 text-center">
      <p>{text}</p>
      <Button asChild>
        <Link to={to}>Back</Link>
      </Button>
    </div>
  );
}

interface PlayerProps {
  title: string;
  /** Where "End session" and "Done" go. */
  exitTo: string;
  learning: LearningState;
  /** The session's questions, built once when the session starts. */
  build: (seed: number) => SessionItem[];
  emptyText?: string;
  /** A scenario set's problem, shown above every question of the set. */
  banner?: string;
  onRestart: () => void;
}

/** Session player (spec §7.2): one question at a time, full screen, Check → feedback. */
function Player({ title, exitTo, learning, build, emptyText, banner, onRestart }: PlayerProps) {
  const navigate = useNavigate();
  const content = practiceContent();
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 31));
  const [queue, setQueue] = useState<SessionItem[]>(() => build(seed));
  // Snapshot at the start: atoms new to the learner get a Learn card (L0), and the summary
  // shows the levels passed during the session.
  const [startMastery] = useState(() => learning.mastery);
  const [learned, setLearned] = useState<Set<string>>(() => new Set());
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState<Draft>();
  const [result, setResult] = useState<QuestionResult>();
  const [hint, setHint] = useState(false);
  // The question right after a Learn card is answered with the example still in view.
  const [afterLearn, setAfterLearn] = useState(false);
  const [guessed, setGuessed] = useState(false);
  const [dontKnow, setDontKnow] = useState(false);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [log, setLog] = useState<SessionLogEntry[]>([]);
  const [startedAt] = useState(() => Date.now());
  const [finishedAt, setFinishedAt] = useState(0);
  const shownAt = useRef(0);
  const attemptId = useRef<string | undefined>(undefined);

  const item = queue[index];
  const variant = useMemo(() => {
    const q = item ? content.questions.get(item.questionId) : undefined;
    return q ? makeVariant(q, item!.variant) : undefined;
  }, [item, content]);
  const done = index >= queue.length;
  // L0 (spec §3.3): the first question with a command the learner has never practised shows
  // its worked example first.
  // Labs (L4–L5) apply commands already learned, so they never open with a Learn card.
  // Commands typed on the way to the answer (`router ospf 1`) are taught first (D-QA-08).
  const learnAtom = [
    ...(variant ? (content.prereqs.get(variant.question.id) ?? []) : []),
    ...(variant?.question.atoms ?? []),
  ]
    .filter(() => !isLab(variant!.question))
    .filter((id) => !learned.has(id) && startMastery.get(id)?.started === false)
    .map((id) => content.atoms.get(id))
    .find((a) => a?.syntax !== undefined);

  // Sync waits while the session runs ("I guessed" may still change the last answer) and
  // runs when it ends (spec §8.6).
  useEffect(() => {
    if (done) return;
    pauseSync(true);
    return () => pauseSync(false);
  }, [done]);

  // The answer time of each question starts when it is shown.
  useEffect(() => {
    shownAt.current = Date.now();
  }, [index]);

  function check() {
    if (!variant || !draft || result) return;
    const q = variant.question;
    const r = gradeQuestion(q, draft.response, { topologies: content.topologies });
    // A re-asked item is a second try, and the answer right after a Learn card copies the
    // example: both assisted (spec §6.2), so they don't count as recall.
    const assisted = draft.assisted || hint || item?.relearn === true || afterLearn;
    const durationMs = Date.now() - shownAt.current;
    setResult(r);
    const nextCombo = r.outcome === 'correct' ? combo + 1 : 0;
    setCombo(nextCombo);
    setBestCombo(Math.max(bestCombo, nextCombo));
    setLog([
      ...log,
      { questionId: q.id, outcome: r.outcome, atoms: q.atoms, retry: item?.relearn === true },
    ]);
    if (r.outcome !== 'correct') setQueue(requeue(queue, index));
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

  /** "I don't know" (Joseph): show the answer, count it as wrong, list it under Don't know. */
  function giveUp() {
    if (!variant || result) return;
    const q = variant.question;
    const durationMs = Date.now() - shownAt.current;
    setResult(dontKnowResult(q));
    setDontKnow(true);
    setCombo(0);
    setLog([
      ...log,
      { questionId: q.id, outcome: 'incorrect', atoms: q.atoms, retry: item?.relearn === true },
    ]);
    setQueue(requeue(queue, index));
    attemptId.current = undefined;
    void recordAttempt({
      questionId: q.id,
      questionRev: q.rev,
      variantSeed: String(variant.seed),
      answeredAt: new Date().toISOString(),
      outcome: 'incorrect',
      rating: 1,
      answerMode: draft?.answerMode ?? defaultMode(q),
      hintsUsed: hint ? 1 : 0,
      guessed: false,
      durationMs,
      errorClass: DONT_KNOW,
    });
  }

  function markGuessed(value: boolean) {
    setGuessed(value);
    const id = attemptId.current;
    if (!id || !draft) return;
    // A guessed correct answer counts as assisted (spec §3.4).
    const rating = rateAnswer({
      outcome: 'correct',
      assisted: value || draft.assisted || hint || item?.relearn === true || afterLearn,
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
    setAfterLearn(false);
    setGuessed(false);
    setDontKnow(false);
    window.scrollTo({ top: 0 });
  }

  function gotIt() {
    if (learnAtom) setLearned(new Set([...learned, learnAtom.id]));
    // Only the question's own command is copied from the card; a prerequisite is not.
    setAfterLearn(
      afterLearn || (learnAtom !== undefined && variant!.question.atoms.includes(learnAtom.id)),
    );
    shownAt.current = Date.now();
  }

  // Enter checks, then continues (spec §7.4). Terminals handle their own Enter.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Enter' || e.defaultPrevented) return;
      if (learnAtom) {
        if (e.target instanceof HTMLAnchorElement) return;
        e.preventDefault();
        gotIt();
        return;
      }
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
    return <Empty text={emptyText ?? 'There are no questions for this yet.'} to={exitTo} />;
  }
  if (done) {
    return (
      <SessionSummary
        exitTo={exitTo}
        title={title}
        startMastery={startMastery}
        log={log}
        bestCombo={bestCombo}
        durationMs={finishedAt - startedAt}
        onRestart={onRestart}
      />
    );
  }

  const q = variant!.question;
  const progress = log.length / Math.max(queue.length, 1);
  // The counter counts the session's questions; re-asked items don't make the total grow.
  const questionCount = queue.filter((x) => !x.relearn).length;
  const questionNo = queue.slice(0, index + 1).filter((x) => !x.relearn).length;
  const typed = draft?.response.type === 'type-command' ? draft.response.input : undefined;
  const hintText =
    q.hint?.en ??
    (q.type === 'type-command'
      ? syntaxHint(q.atoms.map((id) => content.atoms.get(id) ?? {}))
      : undefined);

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="mx-auto flex w-full max-w-2xl items-center gap-3 px-4 pt-4 pb-2">
        <Button
          variant="ghost"
          size="icon"
          aria-label="End session"
          onClick={() => navigate(exitTo)}
        >
          <X className="size-6" />
        </Button>
        <ProgressBar value={progress} label={`${title}: question ${index + 1}`} />
        <span className="flex w-14 items-center justify-end gap-1 text-sm text-muted tabular-nums">
          {item!.relearn ? (
            // The mistakes come back at the end: show how many are left to fix.
            <>
              <RotateCcw className="size-4" aria-label="Mistakes left" />
              {queue.length - index}
            </>
          ) : (
            `${questionNo}/${questionCount}`
          )}
        </span>
      </header>

      {learnAtom ? (
        <LearnCard atom={learnAtom} onDone={gotIt} />
      ) : (
        <>
          <main
            className={cn(
              'mx-auto w-full flex-1 space-y-5 px-4 pt-4 pb-8',
              // Outputs and a topology need room: side by side with the questions on a PC.
              q.type === 'exhibit' || q.type === 'investigate' || isLab(q)
                ? 'max-w-6xl'
                : 'max-w-2xl',
            )}
          >
            {banner && (
              <p className="rounded-xl border bg-surface px-4 py-3 text-sm">
                <span className="font-semibold text-accent">Problem: </span>
                {banner}
              </p>
            )}
            <div className="space-y-2">
              <p className="text-sm font-semibold tracking-wide text-accent uppercase">
                {item!.relearn
                  ? 'Fix your mistake'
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
            {hint && hintText && (
              <p className="flex items-start gap-2 rounded-lg bg-warning/10 p-3 text-sm">
                <Lightbulb className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                <span>
                  <RichText text={hintText} />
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
                dontKnow={dontKnow}
                onGuessed={draft?.answerMode === 'choice' ? markGuessed : undefined}
                onContinue={next}
              />
            ) : (
              <div className="border-t bg-surface">
                <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                  {hintText && !hint && (
                    <Button
                      variant="outline"
                      onClick={() => setHint(true)}
                      className="h-12 rounded-xl"
                    >
                      <Lightbulb aria-hidden="true" /> Hint
                    </Button>
                  )}
                  <Button variant="ghost" onClick={giveUp} className="h-12 rounded-xl text-muted">
                    <CircleHelp aria-hidden="true" /> I don&apos;t know
                  </Button>
                  {q.type === 'match' ? (
                    // Match checks itself when every pair is found (D-P4-12).
                    <p className="ml-auto flex h-12 items-center text-sm text-muted">
                      Tap two that match
                    </p>
                  ) : (
                    <Button
                      onClick={check}
                      disabled={!draft}
                      className={cn(
                        'ml-auto h-12 min-w-28 sm:min-w-36 rounded-xl text-base font-semibold',
                        !draft && 'opacity-40',
                      )}
                    >
                      {isLab(q) ? 'Check my work' : 'Check'}
                    </Button>
                  )}
                </div>
              </div>
            )}
          </footer>
        </>
      )}
    </div>
  );
}

/** L0 Learn card (spec §3.2): a worked example before the first question on a new command. */
function LearnCard({ atom, onDone }: { atom: CommandAtom; onDone: () => void }) {
  const isIos = atom.mode !== undefined && !atom.mode.startsWith('host-');
  const promptText = isIos
    ? prompt({
        hostname: exampleHost(
          atom,
          practiceContent().topics.find((t) => t.id === atom.topicId)?.domain,
        ),
        mode: atom.mode as IosMode,
      })
    : '';
  return (
    <>
      <main className="mx-auto w-full max-w-2xl flex-1 space-y-5 px-4 pt-4 pb-8">
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-sm font-semibold tracking-wide text-accent uppercase">
            <Sparkles className="size-4" aria-hidden="true" /> New command
          </p>
          <h1 className="text-xl leading-snug font-semibold md:text-2xl">{atom.title}</h1>
          <p className="text-muted">
            <RichText text={atom.purpose.en} />
          </p>
        </div>
        <TerminalBox>
          <PromptLine prompt={promptText}>{atom.syntax}</PromptLine>
          {atom.example && atom.example !== atom.syntax && (
            <PromptLine prompt={promptText}>
              <span className="text-[#8b98a5]">e.g.</span> {atom.example}
            </PromptLine>
          )}
        </TerminalBox>
      </main>
      <footer className="sticky bottom-0 z-10 border-t bg-surface">
        <div className="mx-auto flex max-w-2xl px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Button
            onClick={onDone}
            className="ml-auto h-12 min-w-36 rounded-xl text-base font-semibold"
          >
            Got it
          </Button>
        </div>
      </footer>
    </>
  );
}
