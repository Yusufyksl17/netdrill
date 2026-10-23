import { Link } from 'react-router';
import { basicStats } from '@/core/stats/stats';
import { useLearning } from '@/data/learning';
import { practiceContent } from '@/data/practice';
import { Ring } from '@/features/practice/ui';

/**
 * Profile stats, one card (Joseph, 2026-10-23): answers, how many were right, streak and the
 * last 7 days. Weak spots are on Home; per-topic progress is on the Practice page.
 */
export function StatsSection() {
  const learning = useLearning();
  const content = practiceContent();
  if (learning === undefined) return <p className="text-sm text-muted">Loading…</p>;
  const { attempts, streak } = learning;
  if (attempts.length === 0) {
    return (
      <p className="text-sm text-muted">
        No answers yet.{' '}
        <Link to="/practice" className="text-accent hover:underline">
          Start practising
        </Link>
      </p>
    );
  }
  const stats = basicStats(attempts, (id) => content.questions.get(id)?.atoms ?? []);
  const max = Math.max(1, ...stats.last7Days.map((d) => d.answered));
  const weekday = (date: string) =>
    new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'narrow' });

  return (
    <div className="space-y-4 rounded-2xl border bg-surface p-4">
      <div className="flex items-center gap-4">
        <Ring value={stats.total.accuracy} size={64} label="Answers right" />
        <div className="text-sm">
          <p className="text-lg font-semibold">{stats.total.answered} answers</p>
          <p className="text-muted">
            {streak.current} day streak · best {streak.best}
          </p>
        </div>
      </div>
      <div
        className="flex h-16 items-end gap-2"
        role="img"
        aria-label="Answers per day, last 7 days"
      >
        {stats.last7Days.map((d) => (
          <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
            <div
              className="w-full rounded-t bg-accent/70"
              style={{ height: `${Math.max(2, (d.answered / max) * 44)}px` }}
              title={`${d.date}: ${d.answered}`}
            />
            <span className="text-[10px] text-muted">{weekday(d.date)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
