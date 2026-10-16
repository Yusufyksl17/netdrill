import { Dumbbell, Flame } from 'lucide-react';
import { Link } from 'react-router';
import { localDate } from '@/core/stats/stats';
import { Button } from '@/components/ui/button';
import { useAttempts } from '@/data/db';

/** Home (spec §7.1). Phase 4 adds today's plan, the daily goal ring and the streak. */
export function HomePage() {
  const attempts = useAttempts() ?? [];
  const today = localDate(new Date());
  const answeredToday = attempts.filter((a) => localDate(new Date(a.answeredAt)) === today);
  const correctToday = answeredToday.filter((a) => a.outcome === 'correct').length;

  return (
    <section aria-labelledby="page-title" className="mx-auto max-w-md space-y-6 pt-4">
      <div className="space-y-2">
        <h1 id="page-title" className="text-2xl font-semibold tracking-tight">
          {attempts.length === 0 ? 'Welcome to NetDrill' : 'Welcome back'}
        </h1>
        <p className="text-muted">Practise IOS commands a few minutes a day.</p>
      </div>
      <div className="overflow-hidden rounded-xl bg-term-bg p-4 font-mono text-sm text-[#e6edf3]">
        <p>
          <span className="text-term-prompt">SW1(config)#</span> vlan 10
        </p>
        <p>
          <span className="text-term-prompt">SW1(config-vlan)#</span> name SALES
          <span className="ml-0.5 inline-block w-2 animate-pulse bg-term-prompt">&nbsp;</span>
        </p>
      </div>
      {answeredToday.length > 0 && (
        <p className="flex items-center gap-2 text-sm">
          <Flame className="size-4 text-warning" aria-hidden="true" />
          Today: {answeredToday.length} answers, {correctToday} correct
        </p>
      )}
      <Button asChild className="h-14 w-full rounded-2xl text-base font-semibold">
        <Link to="/practice">
          <Dumbbell aria-hidden="true" /> Start practising
        </Link>
      </Button>
    </section>
  );
}
