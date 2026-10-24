import { CalendarCheck, Dumbbell, Flame, Snowflake } from 'lucide-react';
import { Link, Navigate } from 'react-router';
import { InstallCard } from '@/app/layout/Pwa';
import { useSettings } from '@/app/settings';
import { basicStats } from '@/core/stats/stats';
import { Button } from '@/components/ui/button';
import { useLearning } from '@/data/learning';
import { practiceContent } from '@/data/practice';
import { Ring } from '@/features/practice/ui';

/** Home (spec §7.1): daily goal ring, streak, start review, weak spots. */
export function HomePage() {
  const learning = useLearning();
  const settings = useSettings();
  const content = practiceContent();
  if (!learning) return <p className="text-muted">Loading…</p>;
  if (!settings.onboarded && learning.attempts.length === 0) return <Navigate to="/welcome" />;

  const { streak } = learning;
  const fresh = Math.min(learning.newLeft, learning.newAvailable.length);
  const todo = learning.due.length + fresh;
  const weak = basicStats(learning.attempts, (id) => content.questions.get(id)?.atoms ?? [])
    .weakestAtoms.slice(0, 3)
    .map((w) => content.atoms.get(w.atom))
    .filter((a) => a !== undefined);

  return (
    <section aria-labelledby="page-title" className="mx-auto max-w-md space-y-6 pt-4">
      <h1 id="page-title" className="text-2xl font-semibold tracking-tight">
        {learning.attempts.length === 0 ? 'Welcome to NetDrill' : 'Welcome back'}
      </h1>

      <div className="flex items-center gap-4 rounded-2xl border-2 bg-surface p-4">
        <Ring
          value={Math.min(1, streak.today / streak.goal)}
          size={84}
          label="Daily goal"
          text={`${streak.today}/${streak.goal}`}
        />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-semibold">
            {streak.goalMetToday ? 'Goal reached!' : `${streak.goal - streak.today} answers to go`}
          </p>
          <p className="flex items-center gap-1.5 text-sm">
            <Flame
              className={streak.current > 0 ? 'size-5 text-warning' : 'size-5 text-muted'}
              aria-hidden="true"
            />
            <span>
              <span className="font-semibold">{streak.current}</span> day streak
            </span>
          </p>
          {streak.freezeLeft && streak.current > 0 && (
            <p className="flex items-center gap-1.5 text-xs text-muted">
              <Snowflake className="size-3.5" aria-hidden="true" /> 1 freeze left this week
            </p>
          )}
        </div>
      </div>

      <Button asChild className="h-14 w-full rounded-2xl text-base font-semibold">
        <Link to={todo > 0 ? '/review/session?kind=daily' : '/practice'}>
          {todo > 0 ? (
            <>
              <CalendarCheck aria-hidden="true" /> Start review
            </>
          ) : (
            <>
              <Dumbbell aria-hidden="true" /> Practise a topic
            </>
          )}
        </Link>
      </Button>
      {/* One number on Home (Joseph, 2026-10-23): the daily goal. How many reviews are due is
          on the Review page; here one line says what a review is. */}
      <p className="-mt-3 text-center text-sm text-muted">
        {todo > 0
          ? 'Questions you answered before come back just before you would forget them.'
          : 'Nothing due today. Practise any topic for fun.'}
      </p>

      {todo > 0 && (
        <Button variant="outline" asChild className="h-12 w-full rounded-2xl">
          <Link to="/practice">
            <Dumbbell aria-hidden="true" /> Practise a topic
          </Link>
        </Button>
      )}

      <InstallCard />

      {weak.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-muted">Needs work</p>
          <ul className="space-y-1">
            {weak.map((a) => (
              <li key={a.id}>
                <Link
                  to={`/library/${a.id}`}
                  className="block rounded-lg border bg-surface px-3 py-2 text-sm hover:border-accent"
                >
                  {a.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
