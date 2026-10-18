import { CalendarCheck, CircleHelp, RotateCcw, Timer } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { ACTIVITIES } from '@/core/srs/config';
import { Button } from '@/components/ui/button';
import { newItems, useLearning } from '@/data/learning';
import { practiceContent } from '@/data/practice';
import { cn } from '@/lib/utils';

type Filter = 'all' | 'commands';

/** Review (spec §7.1): Daily Review, the Mistakes queue, and Exam mode later. */
export function ReviewPage() {
  const learning = useLearning();
  const [filter, setFilter] = useState<Filter>('all');
  if (!learning) return <p className="text-muted">Loading…</p>;

  const types: readonly string[] | undefined =
    filter === 'commands' ? ACTIVITIES.commands : undefined;
  const pick = (type: string) => !types || types.includes(type);
  const due = learning.due.filter((q) => pick(q.type)).length;
  const fresh = Math.min(learning.newLeft, newItems(learning, types).length);
  const mistakes = learning.mistakes.filter((q) => pick(q.type)).length;
  const unknown = learning.dontKnow.filter((q) => pick(q.type));
  // Where the gaps are: topics with "I don't know" answers, most first.
  const gaps = new Map<string, number>();
  for (const q of unknown) gaps.set(q.topicId, (gaps.get(q.topicId) ?? 0) + 1);
  const topicTitle = new Map(practiceContent().topics.map((t) => [t.id, t.title]));
  const mode = filter === 'commands' ? '&mode=commands' : '';

  return (
    <section aria-labelledby="page-title" className="mx-auto max-w-md space-y-6">
      <h1 id="page-title" className="text-2xl font-semibold tracking-tight">
        Review
      </h1>

      <div role="group" aria-label="Question types" className="flex gap-2">
        {(
          [
            ['all', 'Everything'],
            ['commands', 'Commands only'],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={value}
            size="sm"
            variant={filter === value ? 'default' : 'outline'}
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
            className="rounded-full"
          >
            {label}
          </Button>
        ))}
      </div>

      <Card
        to={`/review/session?kind=daily${mode}`}
        icon={CalendarCheck}
        title="Daily Review"
        text={due + fresh === 0 ? 'All done for today' : `${due} to review · ${fresh} new`}
        primary
        disabled={due + fresh === 0}
      />
      <Card
        to={`/review/session?kind=mistakes${mode}`}
        icon={RotateCcw}
        title="Mistakes"
        text={mistakes === 0 ? 'Nothing to fix' : `${mistakes} to fix`}
        disabled={mistakes === 0}
      />
      <div className="space-y-2">
        <Card
          to={`/review/session?kind=dontknow${mode}`}
          icon={CircleHelp}
          title="Don’t know"
          text={unknown.length === 0 ? 'Nothing here' : `${unknown.length} to learn`}
          disabled={unknown.length === 0}
        />
        {gaps.size > 0 && (
          <ul aria-label="Gaps by topic" className="flex flex-wrap gap-2">
            {[...gaps]
              .sort((a, b) => b[1] - a[1])
              .map(([topic, n]) => (
                <li
                  key={topic}
                  className="rounded-full border bg-surface px-3 py-1 text-sm text-muted"
                >
                  {topicTitle.get(topic) ?? topic} · {n}
                </li>
              ))}
          </ul>
        )}
      </div>
      <div className="flex items-center gap-4 rounded-2xl border-2 border-dashed p-4 text-muted">
        <Timer className="size-7 shrink-0" aria-hidden="true" />
        <span>
          <span className="block text-lg font-semibold">Exam mode</span>
          <span className="block text-sm">Coming later</span>
        </span>
      </div>
    </section>
  );
}

function Card({
  to,
  icon: Icon,
  title,
  text,
  primary,
  disabled,
}: {
  to: string;
  icon: typeof Timer;
  title: string;
  text: string;
  primary?: boolean;
  disabled?: boolean;
}) {
  const body = (
    <>
      <Icon className="size-7 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-semibold">{title}</span>
        <span className={cn('block text-sm', primary && !disabled ? 'opacity-80' : 'text-muted')}>
          {text}
        </span>
      </span>
    </>
  );
  const base = 'flex items-center gap-4 rounded-2xl border-2 border-b-4 p-4';
  if (disabled) {
    return <div className={cn(base, 'bg-surface opacity-60')}>{body}</div>;
  }
  return (
    <Link
      to={to}
      className={cn(
        base,
        'transition-colors duration-150',
        primary
          ? 'border-accent bg-accent text-accent-contrast hover:bg-accent/90'
          : 'bg-surface hover:border-accent',
      )}
    >
      {body}
    </Link>
  );
}
