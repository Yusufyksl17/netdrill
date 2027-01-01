import {
  ArrowLeft,
  BookOpen,
  Check,
  ListChecks,
  Network,
  PlayCircle,
  RotateCcw,
  Route,
  Search,
  Terminal,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { resetTopic, updateSettings, useSettings } from '@/app/settings';
import { ACTIVITIES, SESSION_LENGTH_CHOICES, type Activity } from '@/core/srs/config';
import { solvedQuestions } from '@/core/stats/stats';
import { useLearning } from '@/data/learning';
import { practiceContent } from '@/data/practice';
import { Segmented } from '@/components/Segmented';
import { Button } from '@/components/ui/button';
import { explainersForTopic } from '@/features/explainers/explainers';
import { cn } from '@/lib/utils';
import { plannedSessionSize } from './topicSession';
import { Ring } from './ui';

const ACTIVITY_INFO: Record<Activity, { title: string; text: string; icon: typeof Terminal }> = {
  commands: { title: 'Commands', text: 'Type IOS commands', icon: Terminal },
  quiz: { title: 'Quiz', text: 'Choose, match, fill in, put in order', icon: ListChecks },
  diagnose: { title: 'Diagnose', text: 'Read show outputs, find the answer', icon: Search },
  labs: { title: 'Labs', text: 'Configure devices, fix broken networks', icon: Network },
};

/** A topic: pick an activity and start (spec §3.6, D-P3-09). */
export function TopicPage() {
  const { topicId = '' } = useParams();
  const content = practiceContent();
  const topic = content.topics.find((t) => t.id === topicId);
  const learning = useLearning();
  const settings = useSettings();
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  if (!topic) {
    return <p className="text-muted">Topic not found.</p>;
  }
  if (!learning) return <p className="text-muted">Loading…</p>;
  // One number per screen (Joseph, 2026-10-23): questions solved. The per-command levels stay
  // behind the scenes for scheduling and in the Library.
  const { attempts } = learning;
  const questions = content.byTopic.get(topic.id) ?? [];
  const scenarios = content.scenariosByTopic.get(topic.id) ?? [];
  const explainers = explainersForTopic(topic.id);
  const solved = solvedQuestions(attempts);
  const progress = (list: typeof questions) =>
    list.length > 0 ? list.filter((q) => solved.has(q.id)).length / list.length : 0;
  const done = questions.filter((q) => solved.has(q.id)).length;
  // "Start over" (D-UX-11) only shows once the topic has answers that count.
  const started = attempts.some((a) => content.questions.get(a.questionId)?.topicId === topic.id);

  return (
    <section aria-labelledby="page-title" className="mx-auto max-w-md space-y-6">
      <Link
        to="/practice"
        className="inline-flex items-center gap-1 text-sm text-muted hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Topics
      </Link>
      <div className="flex items-center gap-4">
        <Ring value={progress(questions)} size={72} label="Progress" />
        <div className="min-w-0">
          <h1 id="page-title" className="text-2xl font-semibold tracking-tight">
            {topic.title}
          </h1>
          <p className="text-sm text-muted">
            {done} of {questions.length} questions solved
          </p>
          <ExamTopics refs={topic.examRefs} />
        </div>
      </div>
      {/* Explainers first: they teach the idea before the drills (Joseph could not find them at the bottom). */}
      {explainers.length > 0 && (
        <section aria-labelledby="explainers-title" className="space-y-2">
          <h2 id="explainers-title" className="flex items-center gap-2 font-semibold">
            <PlayCircle className="size-5 text-accent" aria-hidden="true" /> How it works
          </h2>
          <ul className="grid gap-2">
            {explainers.map((ex) => (
              <li key={ex.id}>
                <Link
                  to={`/explain/${ex.id}`}
                  className="flex items-center gap-3 rounded-2xl border-2 border-b-4 border-accent bg-accent/10 p-4 transition-colors duration-150 hover:bg-accent/20"
                >
                  <PlayCircle className="size-8 shrink-0 text-accent" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{ex.title}</span>
                    <span className="block text-sm text-muted">{ex.summary}</span>
                  </span>
                  <span className="text-sm text-muted tabular-nums">{ex.steps.length} steps</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {questions.length === 0 ? (
        <p className="text-muted">Questions for this topic are coming soon.</p>
      ) : (
        <div className="grid gap-3">
          {(Object.keys(ACTIVITIES) as Activity[]).map((activity, i) => {
            const list = questions.filter((q) =>
              (ACTIVITIES[activity] as readonly string[]).includes(q.type),
            );
            if (list.length === 0) return null;
            const { title, text, icon: Icon } = ACTIVITY_INFO[activity];
            const solvedHere = list.filter((q) => solved.has(q.id)).length;
            // A finished activity keeps its count and says what tapping it starts (D-UX-10):
            // a review whose length matches the session counter.
            const finished = solvedHere === list.length;
            const reviewSize = finished
              ? plannedSessionSize(questions, learning, activity, settings.sessionLength)
              : 0;
            return (
              <Link
                key={activity}
                to={`/session/${topic.id}?mode=${activity}`}
                className={cn(
                  'flex items-center gap-4 rounded-2xl border-2 border-b-4 p-4 transition-colors duration-150',
                  i === 0
                    ? 'border-accent bg-accent text-accent-contrast hover:bg-accent/90'
                    : 'bg-surface hover:border-accent',
                )}
              >
                <Icon className="size-7 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-semibold">{title}</span>
                  <span className={cn('block text-sm', i === 0 ? 'opacity-80' : 'text-muted')}>
                    {finished ? `Done · Review ${reviewSize} questions` : text}
                  </span>
                </span>
                <span
                  className={cn(
                    'inline-flex items-center gap-1 text-sm tabular-nums',
                    i === 0 ? 'opacity-80' : 'text-muted',
                  )}
                >
                  {finished && <Check className="size-4" aria-label="Done" />}
                  {solvedHere}/{list.length}
                </span>
              </Link>
            );
          })}
        </div>
      )}
      {questions.length > 0 && (
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-muted">Questions per session</span>
          <Segmented
            label="Questions per session"
            options={SESSION_LENGTH_CHOICES.map((n) => ({ value: n as number, label: n }))}
            value={settings.sessionLength}
            onChange={(sessionLength) => updateSettings({ sessionLength })}
          />
        </div>
      )}
      {scenarios.length > 0 && (
        <section aria-labelledby="scenarios-title" className="space-y-2">
          <h2 id="scenarios-title" className="flex items-center gap-2 font-semibold">
            <Route className="size-5 text-accent" aria-hidden="true" /> Scenarios
          </h2>
          <p className="text-sm text-muted">One problem, step by step: which command shows what.</p>
          <ul className="grid gap-2">
            {scenarios.map((sc) => (
              <li key={sc.id}>
                <Link
                  to={`/scenario/${sc.id}`}
                  className="flex items-center gap-3 rounded-2xl border-2 bg-surface p-4 transition-colors duration-150 hover:border-accent"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{sc.title}</span>
                    <span className="block text-sm text-muted">{sc.problem.en}</span>
                  </span>
                  <span className="text-sm text-muted tabular-nums">{sc.steps.length} steps</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/library?topic=${topic.id}`}
          className="inline-flex items-center gap-2 text-sm text-muted hover:text-text"
        >
          <BookOpen className="size-4" aria-hidden="true" /> Commands in this topic
        </Link>
        {started && !confirmReset && (
          <button
            type="button"
            onClick={() => {
              setResetDone(false);
              setConfirmReset(true);
            }}
            className="inline-flex items-center gap-2 text-sm text-muted hover:text-text"
          >
            <RotateCcw className="size-4" aria-hidden="true" /> Start over
          </button>
        )}
      </div>
      {confirmReset && (
        <div
          role="alertdialog"
          aria-label="Start this topic over"
          className="space-y-3 rounded-2xl border-2 border-danger bg-surface p-4"
        >
          <p className="font-semibold">Start this topic over?</p>
          <p className="text-sm text-muted">
            Your progress in this topic goes back to 0, and every question comes back as new. This
            cannot be undone. Other topics stay as they are.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              className="bg-danger text-white hover:bg-danger/90"
              onClick={() => {
                resetTopic(topic.id);
                setConfirmReset(false);
                setResetDone(true);
              }}
            >
              <RotateCcw aria-hidden="true" /> Start over
            </Button>
            <Button variant="outline" onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {resetDone && !started && (
        <p role="status" className="text-sm text-muted">
          This topic starts fresh. Pick an activity to begin.
        </p>
      )}
    </section>
  );
}

/**
 * Where the topic sits in the exam blueprints (D-P9-05). The CCNA 200-301 v2.0 exam starts on
 * 3 February 2027; a topic it no longer lists says so, so the learner can plan.
 */
function ExamTopics({ refs }: { refs: { version: string; code: string }[] }) {
  const codes = (v: string) =>
    refs
      .filter((r) => r.version === v)
      .map((r) => r.code)
      .join(', ');
  const v2 = codes('v2.0');
  return (
    <p className="text-xs text-muted" data-testid="exam-topics">
      {codes('v1.1') && <>Exam v1.1: {codes('v1.1')} · </>}
      {v2 ? (
        <>
          {codes('v1.1') ? 'v2.0' : 'Exam v2.0'}: {v2}
          {!codes('v1.1') && ' (new in v2.0)'}
        </>
      ) : (
        <span className="text-warning">Not in CCNA v2.0 (from Feb 2027)</span>
      )}
    </p>
  );
}
