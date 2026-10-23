import { ArrowLeft, BookOpen, ListChecks, Network, Search, Terminal } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { ACTIVITIES, type Activity } from '@/core/srs/config';
import { solvedQuestions } from '@/core/stats/stats';
import { useLearning } from '@/data/learning';
import { practiceContent } from '@/data/practice';
import { cn } from '@/lib/utils';
import { AtomMasteryList } from './Mastery';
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
  if (!topic) {
    return <p className="text-muted">Topic not found.</p>;
  }
  if (!learning) return <p className="text-muted">Loading…</p>;
  const { attempts, mastery } = learning;
  const atoms = (content.atomsByTopic.get(topic.id) ?? []).filter((a) => mastery.has(a.id));
  // Facts are known, not mastered (they have no Recall level): count commands only.
  const commands = atoms.filter((a) => a.kind !== 'fact');
  const masteredCount = commands.filter((a) => mastery.get(a.id)!.mastered).length;
  const questions = content.byTopic.get(topic.id) ?? [];
  const solved = solvedQuestions(attempts);
  const progress = (list: typeof questions) =>
    list.length > 0 ? list.filter((q) => solved.has(q.id)).length / list.length : 0;
  const done = questions.filter((q) => solved.has(q.id)).length;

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
          {commands.length > 0 && (
            <p className="text-sm text-muted">
              {masteredCount} of {commands.length} commands mastered
            </p>
          )}
        </div>
      </div>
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
                    {text}
                  </span>
                </span>
                <span className={cn('text-sm tabular-nums', i === 0 ? 'opacity-80' : 'text-muted')}>
                  {list.filter((q) => solved.has(q.id)).length}/{list.length}
                </span>
              </Link>
            );
          })}
        </div>
      )}
      {atoms.length > 0 && (
        <section aria-labelledby="mastery-title" className="space-y-2">
          <h2
            id="mastery-title"
            className="text-sm font-semibold tracking-wide text-muted uppercase"
          >
            Your level per command
          </h2>
          <p className="text-sm text-muted">Tap a command to see what the next level needs.</p>
          <AtomMasteryList atoms={atoms} mastery={mastery} />
        </section>
      )}
      <Link
        to={`/library?topic=${topic.id}`}
        className="inline-flex items-center gap-2 text-sm text-muted hover:text-text"
      >
        <BookOpen className="size-4" aria-hidden="true" /> Commands in this topic
      </Link>
    </section>
  );
}
