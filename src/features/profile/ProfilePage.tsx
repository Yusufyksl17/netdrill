import { BookOpenCheck, ListChecks, Moon, Sun, Terminal } from 'lucide-react';
import { useState } from 'react';
import { lazyPage } from '@/app/lazy';
import { updateSettings, useSettings, type Settings } from '@/app/settings';
import { Link } from 'react-router';
import { getTheme, setTheme, type Theme } from '@/app/theme';
import { PagePlaceholder } from '@/components/PagePlaceholder';
import { DAILY_GOAL_CHOICES, NEW_PER_DAY_CHOICES } from '@/core/srs/config';
import { Button } from '@/components/ui/button';

const StatsSection = lazyPage(() => import('./StatsSection').then((m) => m.StatsSection));

const ANSWER_MODES: { value: Settings['answerMode']; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'type', label: 'Type' },
  { value: 'tokens', label: 'Tokens' },
];

export function ProfilePage() {
  const [theme, setThemeState] = useState<Theme>(getTheme);
  const settings = useSettings();

  function choose(next: Theme) {
    setTheme(next);
    setThemeState(next);
  }

  return (
    <PagePlaceholder
      title="Profile"
      description="Stats, settings, account and sync."
      phase="Phase 6 (account + sync)"
    >
      <section aria-labelledby="stats-title" className="space-y-3">
        <h2 id="stats-title" className="text-lg font-semibold">
          Stats
        </h2>
        <StatsSection />
      </section>

      <section aria-labelledby="learning-title" className="space-y-3">
        <h2 id="learning-title" className="text-lg font-semibold">
          Learning
        </h2>
        <Choices
          label="Daily goal (answers)"
          values={DAILY_GOAL_CHOICES}
          value={settings.dailyGoal}
          onChange={(dailyGoal) => updateSettings({ dailyGoal })}
        />
        <Choices
          label="New questions per day in Daily Review"
          values={NEW_PER_DAY_CHOICES}
          value={settings.newPerDay}
          onChange={(newPerDay) => updateSettings({ newPerDay })}
        />
        <label className="block space-y-1 text-sm">
          <span className="text-muted">Exam date (reviews are planned before it)</span>
          <span className="flex gap-2">
            <input
              type="date"
              value={settings.examDate}
              onChange={(e) => updateSettings({ examDate: e.target.value })}
              className="h-10 rounded-lg border bg-surface px-3"
            />
            {settings.examDate && (
              <Button variant="ghost" onClick={() => updateSettings({ examDate: '' })}>
                Clear
              </Button>
            )}
          </span>
        </label>
        <Button variant="outline" asChild>
          <Link to="/welcome?edit=topics">
            <ListChecks aria-hidden="true" /> Topics I have studied
          </Link>
        </Button>
      </section>

      <section aria-labelledby="practice-title" className="space-y-3">
        <h2 id="practice-title" className="text-lg font-semibold">
          Practice
        </h2>
        <div className="space-y-1">
          <p className="text-sm text-muted">Typed commands start in</p>
          <div role="group" aria-label="Answer mode" className="flex gap-2">
            {ANSWER_MODES.map(({ value, label }) => (
              <Button
                key={value}
                variant={settings.answerMode === value ? 'default' : 'outline'}
                aria-pressed={settings.answerMode === value}
                onClick={() => updateSettings({ answerMode: value })}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={settings.cliHelp}
            onChange={(e) => updateSettings({ cliHelp: e.target.checked })}
            className="size-4 accent-[var(--accent)]"
          />
          Tab completion and ? help in the terminal (marks the answer as helped)
        </label>
      </section>
      <section aria-labelledby="appearance-title" className="space-y-3">
        <h2 id="appearance-title" className="text-lg font-semibold">
          Appearance
        </h2>
        <div role="group" aria-label="Theme" className="flex gap-2">
          <Button
            variant={theme === 'dark' ? 'default' : 'outline'}
            aria-pressed={theme === 'dark'}
            onClick={() => choose('dark')}
          >
            <Moon aria-hidden="true" /> Dark
          </Button>
          <Button
            variant={theme === 'light' ? 'default' : 'outline'}
            aria-pressed={theme === 'light'}
            onClick={() => choose('light')}
          >
            <Sun aria-hidden="true" /> Light
          </Button>
        </div>
      </section>

      <section aria-labelledby="dev-title" className="space-y-2">
        <h2 id="dev-title" className="text-lg font-semibold">
          Developer tools
        </h2>
        <p className="text-sm text-muted">
          Try the command engine directly (abbreviations, modes and IOS error messages), or browse
          the question content and check that every item grades itself.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link to="/playground">
              <Terminal aria-hidden="true" /> Engine playground
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/content-preview">
              <BookOpenCheck aria-hidden="true" /> Content preview
            </Link>
          </Button>
        </div>
      </section>

      <section aria-labelledby="about-title" className="space-y-2">
        <h2 id="about-title" className="text-lg font-semibold">
          About
        </h2>
        <p className="text-sm text-muted">
          NetDrill is an independent learning project and is not affiliated with, endorsed by or
          sponsored by Cisco Systems, Inc. Cisco, CCNA, Cisco IOS and Packet Tracer are trademarks
          or registered trademarks of Cisco Systems, Inc. All questions are original and do not
          contain exam content.
        </p>
        <p className="text-sm text-muted">Code: MIT licence. Question content: CC BY-SA 4.0.</p>
      </section>
    </PagePlaceholder>
  );
}

function Choices<T extends number>({
  label,
  values,
  value,
  onChange,
}: {
  label: string;
  values: readonly T[];
  value: number;
  onChange: (v: T) => void;
}) {
  return (
    <div className="space-y-1">
      <p className="text-sm text-muted">{label}</p>
      <div role="group" aria-label={label} className="flex gap-2">
        {values.map((v) => (
          <Button
            key={v}
            variant={value === v ? 'default' : 'outline'}
            aria-pressed={value === v}
            onClick={() => onChange(v)}
          >
            {v}
          </Button>
        ))}
      </div>
    </div>
  );
}
