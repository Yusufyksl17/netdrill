import { ArrowLeft, BookOpen, Play } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { SESSION_LENGTHS } from '@/core/srs/config';
import { basicStats } from '@/core/stats/stats';
import { Button } from '@/components/ui/button';
import { useAttempts } from '@/data/db';
import { practiceContent } from '@/data/practice';
import { Ring } from './ui';

const LENGTHS = [
  { n: SESSION_LENGTHS.quick, label: 'Quick' },
  { n: SESSION_LENGTHS.standard, label: 'Standard' },
  { n: SESSION_LENGTHS.long, label: 'Long' },
];

/** A topic: pick a session length and start (spec §3.6). */
export function TopicPage() {
  const { topicId = '' } = useParams();
  const content = practiceContent();
  const topic = content.topics.find((t) => t.id === topicId);
  const attempts = useAttempts() ?? [];
  if (!topic) {
    return <p className="text-muted">Topic not found.</p>;
  }
  const count = content.byTopic.get(topic.id)?.length ?? 0;
  const tally = basicStats(attempts, () => []).byTopic[topic.id];

  return (
    <section aria-labelledby="page-title" className="mx-auto max-w-md space-y-6">
      <Link
        to="/practice"
        className="inline-flex items-center gap-1 text-sm text-muted hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Topics
      </Link>
      <div className="flex items-center gap-4">
        <Ring value={tally?.accuracy} size={72} label="Accuracy" />
        <div className="min-w-0">
          <h1 id="page-title" className="text-2xl font-semibold tracking-tight">
            {topic.title}
          </h1>
          <p className="text-sm text-muted">
            {tally ? `${tally.answered} answers so far` : `${count} questions`}
          </p>
        </div>
      </div>
      {count === 0 ? (
        <p className="text-muted">Questions for this topic are coming soon.</p>
      ) : (
        <div className="grid gap-3">
          {LENGTHS.map(({ n, label }) => (
            <Button
              key={n}
              asChild
              variant={n === SESSION_LENGTHS.standard ? 'default' : 'outline'}
              className="h-14 justify-between rounded-2xl px-5 text-base font-semibold"
            >
              <Link to={`/session/${topic.id}?n=${n}`}>
                <span className="flex items-center gap-2">
                  <Play aria-hidden="true" /> {label}
                </span>
                <span className="font-normal opacity-80">{n} questions</span>
              </Link>
            </Button>
          ))}
        </div>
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
