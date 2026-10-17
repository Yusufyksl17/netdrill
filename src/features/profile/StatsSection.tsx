import { Link } from 'react-router';
import type { AnswerMode } from '@/core/srs/config';
import { basicStats } from '@/core/stats/stats';
import { useLearning } from '@/data/learning';
import { practiceContent } from '@/data/practice';
import { Ring } from '@/features/practice/ui';

const MODE_LABEL: Record<AnswerMode, string> = {
  typed: 'Typed',
  tokens: 'Tokens',
  ordered: 'Fill / order',
  choice: 'Choice',
  lab: 'Labs',
};

const pct = (v: number | undefined) => (v === undefined ? '–' : `${Math.round(v * 100)}%`);

/** Basic stats (spec §9 Phase 3): totals, per topic, per answer mode, last 7 days, weak spots. */
export function StatsSection() {
  const learning = useLearning();
  const content = practiceContent();
  if (learning === undefined) return <p className="text-sm text-muted">Loading…</p>;
  const { attempts, streak, forecast } = learning;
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
  const maxDue = Math.max(1, ...forecast.map((d) => d.due));
  const weekday = (date: string) =>
    new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'narrow' });

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4 rounded-xl border bg-surface p-4">
        <Ring value={stats.total.accuracy} size={64} label="Overall accuracy" />
        <div className="text-sm">
          <p className="text-lg font-semibold">{stats.total.answered} answers</p>
          <p className="text-muted">
            {stats.today.answered} today · {stats.total.correct} correct overall
          </p>
          <p className="text-muted">
            Streak {streak.current} {streak.current === 1 ? 'day' : 'days'} · best {streak.best}
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-medium text-muted">Last 7 days</h3>
        <div
          className="flex h-24 items-end gap-2"
          role="img"
          aria-label="Answers per day, last 7 days"
        >
          {stats.last7Days.map((d) => (
            <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
              <div
                className="w-full rounded-t bg-accent/80"
                style={{ height: `${(d.answered / max) * 72}px` }}
                title={`${d.date}: ${d.answered}`}
              />
              <span className="text-[10px] text-muted">{weekday(d.date)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-medium text-muted">Reviews due, next 7 days</h3>
        <div className="flex h-24 items-end gap-2" role="img" aria-label="Reviews due per day">
          {forecast.map((d) => (
            <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-[10px] text-muted tabular-nums">{d.due || ''}</span>
              <div
                className="w-full rounded-t bg-warning/70"
                style={{ height: `${(d.due / maxDue) * 60}px` }}
                title={`${d.date}: ${d.due}`}
              />
              <span className="text-[10px] text-muted">{weekday(d.date)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-medium text-muted">Commands mastered</h3>
        <ul className="space-y-2 text-sm">
          {content.topics
            .filter((t) => stats.byTopic[t.id])
            .map((t) => {
              const atoms = (content.atomsByTopic.get(t.id) ?? []).filter(
                (a) => a.kind !== 'fact' && learning.mastery.has(a.id),
              );
              const mastered = atoms.filter((a) => learning.mastery.get(a.id)!.mastered).length;
              const m = atoms.length > 0 ? mastered / atoms.length : 0;
              return (
                <li key={t.id} className="space-y-1">
                  <div className="flex justify-between">
                    <Link to={`/practice/${t.id}`} className="hover:underline">
                      {t.title}
                    </Link>
                    <span className="text-muted tabular-nums">
                      {mastered}/{atoms.length}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-border">
                    <div className="h-full rounded-full bg-accent" style={{ width: pct(m) }} />
                  </div>
                </li>
              );
            })}
        </ul>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-medium text-muted">Accuracy by topic</h3>
        <ul className="space-y-2 text-sm">
          {content.topics
            .filter((t) => stats.byTopic[t.id])
            .map((t) => {
              const tally = stats.byTopic[t.id]!;
              return (
                <li key={t.id} className="space-y-1">
                  <div className="flex justify-between">
                    <span>{t.title}</span>
                    <span className="text-muted tabular-nums">
                      {pct(tally.accuracy)} · {tally.answered}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-border">
                    <div
                      className="h-full rounded-full bg-success"
                      style={{ width: pct(tally.accuracy) }}
                    />
                  </div>
                </li>
              );
            })}
        </ul>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-medium text-muted">By answer mode</h3>
        <ul className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          {(Object.keys(MODE_LABEL) as AnswerMode[])
            .filter((m) => stats.byMode[m])
            .map((m) => (
              <li key={m} className="rounded-lg border bg-surface p-3">
                <p className="text-muted">{MODE_LABEL[m]}</p>
                <p className="font-semibold">{pct(stats.byMode[m]!.accuracy)}</p>
              </li>
            ))}
        </ul>
      </div>

      {stats.weakestAtoms.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-medium text-muted">Needs work</h3>
          <ul className="space-y-1 text-sm">
            {stats.weakestAtoms.map(({ atom, tally }) => (
              <li key={atom} className="flex justify-between gap-2">
                <Link to={`/library/${atom}`} className="text-accent hover:underline">
                  {content.atoms.get(atom)?.title ?? atom}
                </Link>
                <span className="text-muted tabular-nums">{pct(tally.accuracy)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
