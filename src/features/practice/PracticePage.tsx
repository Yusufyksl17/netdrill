import { Binary, ChevronRight, Hash, Lock, PlayCircle } from 'lucide-react';
import { Link } from 'react-router';
import { useSettings } from '@/app/settings';
import { visibleAttempts } from '@/core/stats/resets';
import { solvedQuestions } from '@/core/stats/stats';
import { useAttempts } from '@/data/db';
import { practiceContent } from '@/data/practice';
import { explainersForTopic } from '@/features/explainers/explainers';
import { DOMAIN_COLOR } from './domain';
import { Ring } from './ui';

const DRILLS = [
  {
    to: '/drill/subnetting',
    title: 'Subnetting',
    text: 'Network, broadcast, hosts, masks',
    icon: Binary,
  },
  {
    to: '/drill/ports',
    title: 'Port numbers',
    text: 'Flash cards: SSH 22, HTTPS 443…',
    icon: Hash,
  },
];

/** Topic grid (spec §7.1 Practice). Topics without questions yet are listed as coming. */
export function PracticePage() {
  const content = practiceContent();
  const attempts = useAttempts() ?? [];
  const { topicResets } = useSettings();
  const solved = solvedQuestions(
    visibleAttempts(attempts, (id) => content.questions.get(id)?.topicId, topicResets),
  );
  const ready = content.topics.filter((t) => (content.byTopic.get(t.id)?.length ?? 0) > 0);
  const coming = content.topics.filter((t) => !ready.includes(t));

  return (
    <section aria-labelledby="page-title" className="space-y-6">
      <h1 id="page-title" className="text-2xl font-semibold tracking-tight">
        Practice
      </h1>
      <section aria-labelledby="drills-title" className="space-y-2">
        <h2 id="drills-title" className="font-semibold">
          Quick drills
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {DRILLS.map(({ to, title, text, icon: Icon }) => (
            <li key={to} className="flex">
              <Link
                to={to}
                className="flex w-full items-center gap-4 rounded-2xl border-2 border-b-4 bg-surface p-4 transition-colors duration-150 hover:border-accent"
              >
                <Icon className="size-8 shrink-0 text-accent" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{title}</span>
                  <span className="block text-sm text-muted">{text}</span>
                </span>
                <ChevronRight className="size-5 text-muted" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <h2 className="font-semibold">Topics</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {ready.map((t) => {
          const questions = content.byTopic.get(t.id)!;
          const done = questions.filter((q) => solved.has(q.id)).length;
          return (
            <li key={t.id} className="flex">
              {/* Same height for every card, also when a long title wraps to two lines. */}
              <Link
                to={`/practice/${t.id}`}
                className="flex min-h-[6.75rem] w-full items-center gap-4 rounded-2xl border-2 border-b-4 bg-surface p-4 transition-colors duration-150 hover:border-accent"
              >
                <Ring value={done / questions.length} label={`${t.title} progress`} />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 font-semibold">{t.title}</span>
                  <span className="flex items-center gap-1.5 text-sm text-muted">
                    <span
                      aria-hidden="true"
                      className="inline-block size-2 rounded-full"
                      style={{ background: DOMAIN_COLOR[t.domain] }}
                    />
                    {done}/{questions.length} solved
                  </span>
                  {explainersForTopic(t.id).length > 0 && (
                    <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-semibold text-accent">
                      <PlayCircle className="size-3.5" aria-hidden="true" /> Animation
                    </span>
                  )}
                </span>
                <ChevronRight className="size-5 text-muted" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>
      {coming.length > 0 && (
        <details className="rounded-xl border bg-surface p-4 text-sm">
          <summary className="cursor-pointer text-muted">
            {coming.length} more topics coming
          </summary>
          <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
            {coming.map((t) => (
              <li key={t.id} className="flex items-center gap-2 text-muted">
                <Lock className="size-3.5" aria-hidden="true" />
                {t.title}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
