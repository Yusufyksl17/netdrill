import { BookOpenCheck, CalendarPlus, ChevronRight, Moon, Sun, Terminal } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { lazyPage } from '@/app/lazy';
import { updateSettings, useSettings, type Settings } from '@/app/settings';
import { getTheme, setTheme, type Theme } from '@/app/theme';
import { Segmented } from '@/components/Segmented';
import { Button } from '@/components/ui/button';
import { DAILY_GOAL_CHOICES, NEW_PER_DAY_CHOICES } from '@/core/srs/config';
import type { ExplainLang } from '@/core/content/localize';
import { downloadReminder } from '@/data/reminder';

/** Commands, questions and the UI stay English; only explanations change (spec §4.8). */
const EXPLAIN_LANG_OPTIONS: { value: ExplainLang; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'tr', label: 'Türkçe' },
];
import {
  keySound,
  playKeySound,
  preloadKeySound,
  warmKeySound,
  type SoundPack,
} from '@/app/keySound';

const StatsSection = lazyPage(() => import('./StatsSection').then((m) => m.StatsSection));
const AccountSection = lazyPage(() => import('./AccountSection').then((m) => m.AccountSection));

const PACKS: { value: SoundPack; label: string }[] = [
  { value: 'deep', label: 'Deep' },
  { value: 'tactile', label: 'Tactile' },
  { value: 'office', label: 'Office' },
];

/** Types a short "show" so the learner can hear a pack before picking it. */
function preview(pack: SoundPack, volume: number) {
  void preloadKeySound(pack).then(() => {
    [...'show', ' ', 'Enter'].forEach((k, i) => {
      window.setTimeout(() => playKeySound(k, pack, volume), i * 120);
    });
  });
}

const ANSWER_MODES: { value: Settings['answerMode']; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'type', label: 'Type' },
  { value: 'tokens', label: 'Tokens' },
];

/**
 * Profile (Joseph, 2026-10-23: "too many different things, tiring to read"): one stats card,
 * the account, then the settings as one list of rows. Rarely used parts are folded.
 */
export function ProfilePage() {
  const [theme, setThemeState] = useState<Theme>(getTheme);
  const settings = useSettings();

  function choose(next: Theme) {
    setTheme(next);
    setThemeState(next);
  }

  return (
    <section aria-labelledby="page-title" className="mx-auto max-w-md space-y-6 pt-4">
      <h1 id="page-title" className="text-2xl font-semibold tracking-tight">
        Profile
      </h1>

      <StatsSection />

      <Group title="Account">
        <div className="p-4">
          <AccountSection />
        </div>
      </Group>

      <Group title="Learning">
        <Row label="Daily goal" note="answers a day">
          <Segmented
            label="Daily goal"
            options={DAILY_GOAL_CHOICES.map((v) => ({ value: v as number, label: v }))}
            value={settings.dailyGoal}
            onChange={(dailyGoal) => updateSettings({ dailyGoal })}
          />
        </Row>
        <Row label="New questions" note="a day in Daily Review">
          <Segmented
            label="New questions per day"
            options={NEW_PER_DAY_CHOICES.map((v) => ({ value: v as number, label: v }))}
            value={settings.newPerDay}
            onChange={(newPerDay) => updateSettings({ newPerDay })}
          />
        </Row>
        <Row label="Exam date" note="reviews are planned before it">
          <span className="flex items-center gap-1">
            <input
              type="date"
              aria-label="Exam date"
              value={settings.examDate}
              onChange={(e) => updateSettings({ examDate: e.target.value })}
              className="h-9 rounded-lg border bg-surface px-2 text-sm"
            />
            {settings.examDate && (
              <Button variant="ghost" size="sm" onClick={() => updateSettings({ examDate: '' })}>
                Clear
              </Button>
            )}
          </span>
        </Row>
        <Row label="Explanations" note="Learn cards and answer explanations">
          <Segmented
            label="Explanation language"
            options={EXPLAIN_LANG_OPTIONS}
            value={settings.explainLang}
            onChange={(explainLang) => updateSettings({ explainLang })}
          />
        </Row>
        <Row label="Daily reminder" note="added to your phone's calendar">
          <span className="flex items-center gap-1">
            <input
              type="time"
              aria-label="Reminder time"
              value={settings.reminderTime}
              onChange={(e) => e.target.value && updateSettings({ reminderTime: e.target.value })}
              className="h-9 rounded-lg border bg-surface px-2 text-sm"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => downloadReminder(settings.reminderTime)}
            >
              <CalendarPlus aria-hidden="true" />
              Add to calendar
            </Button>
          </span>
        </Row>
        <Link
          to="/welcome?edit=topics"
          className="flex items-center justify-between px-4 py-3 text-sm hover:bg-bg/40"
        >
          Topics I have studied
          <ChevronRight className="size-4 text-muted" aria-hidden="true" />
        </Link>
      </Group>

      <Group title="Practice">
        <Row label="Typed commands" note="how you answer">
          <Segmented
            label="Answer mode"
            options={ANSWER_MODES}
            value={settings.answerMode}
            onChange={(answerMode) => updateSettings({ answerMode })}
          />
        </Row>
        <Toggle
          label="Tab completion and ? help"
          note="An answer with help counts as helped."
          checked={settings.cliHelp}
          onChange={(cliHelp) => updateSettings({ cliHelp })}
        />
        <Toggle
          label="Keyboard sound"
          checked={settings.keySound}
          onChange={(on) => updateSettings({ keySound: on })}
        />
        {settings.keySound && (
          <div className="space-y-3 px-4 py-3">
            <Segmented
              label="Keyboard"
              options={PACKS}
              value={settings.keyPack}
              onChange={(keyPack) => {
                updateSettings({ keyPack });
                preview(keyPack, settings.keyVolume);
              }}
            />
            <label className="flex items-center gap-3 text-sm text-muted">
              Volume
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={settings.keyVolume}
                onChange={(e) => updateSettings({ keyVolume: Number(e.target.value) })}
                onPointerUp={() => preview(settings.keyPack, settings.keyVolume)}
                className="block flex-1 accent-[var(--accent)]"
              />
            </label>
            <input
              type="text"
              placeholder="Type here to try it"
              aria-label="Try the keyboard sound"
              onKeyDown={(e) => keySound(e)}
              onFocus={warmKeySound}
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              className="h-9 w-full rounded-lg border bg-surface px-3 font-mono text-sm"
            />
          </div>
        )}
        <Row label="Theme">
          <Segmented
            label="Theme"
            options={[
              {
                value: 'dark' as Theme,
                label: (
                  <>
                    <Moon aria-hidden="true" /> Dark
                  </>
                ),
              },
              {
                value: 'light' as Theme,
                label: (
                  <>
                    <Sun aria-hidden="true" /> Light
                  </>
                ),
              },
            ]}
            value={theme}
            onChange={choose}
          />
        </Row>
      </Group>

      <details className="group rounded-2xl border bg-surface">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm text-muted [&::-webkit-details-marker]:hidden">
          About and developer tools
          <ChevronRight
            className="size-4 transition-transform group-open:rotate-90"
            aria-hidden="true"
          />
        </summary>
        <div className="space-y-3 px-4 pb-4 text-sm text-muted">
          <p>
            NetDrill is an independent learning project and is not affiliated with, endorsed by or
            sponsored by Cisco Systems, Inc. Cisco, CCNA, Cisco IOS and Packet Tracer are trademarks
            or registered trademarks of Cisco Systems, Inc. All questions are original and do not
            contain exam content.
          </p>
          <p>Code: MIT licence. Question content: CC BY-SA 4.0.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/playground">
                <Terminal aria-hidden="true" /> Engine playground
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/content-preview">
                <BookOpenCheck aria-hidden="true" /> Content preview
              </Link>
            </Button>
          </div>
        </div>
      </details>
    </section>
  );
}

/** A titled card whose rows are separated by lines. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="space-y-2">
      <h2 className="px-1 text-sm font-semibold text-muted">{title}</h2>
      <div className="divide-y rounded-2xl border bg-surface">{children}</div>
    </section>
  );
}

/** One setting: its name on the left, the control on the right (below it on a narrow screen). */
function Row({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
      <div className="min-w-0 text-sm">
        <p>{label}</p>
        {note && <p className="text-xs text-muted">{note}</p>}
      </div>
      {children}
    </div>
  );
}

function Toggle({
  label,
  note,
  checked,
  onChange,
}: {
  label: string;
  note?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3 text-sm">
      <span className="min-w-0">
        <span className="block">{label}</span>
        {note && <span className="block text-xs text-muted">{note}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-5 shrink-0 accent-[var(--accent)]"
      />
    </label>
  );
}
