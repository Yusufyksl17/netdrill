import { Check } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { getSettings, updateSettings, type Settings } from '@/app/settings';
import type { Topic } from '@/core/content';
import { DAILY_GOAL_CHOICES } from '@/core/srs/config';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import topicsFile from '../../../content/topics.json';

// Straight from topics.json, so a first visit does not wait for the content packs (spec §8.11).
const TOPICS = [...(topicsFile as Topic[])].sort((a, b) => a.order - b.order);

const ANSWER_MODES: { value: Settings['answerMode']; label: string; text: string }[] = [
  { value: 'auto', label: 'Auto', text: 'Type on PC, tap words on phone' },
  { value: 'type', label: 'Type', text: 'Always type commands' },
  { value: 'tokens', label: 'Tokens', text: 'Always tap words' },
];

/**
 * First run (spec §7.2 Onboarding, ≤ 3 screens): welcome, topics studied, answer mode.
 * `?edit=topics` (Profile → Topics I have studied) shows only the topics screen and goes back
 * to Profile.
 */
export function WelcomePage() {
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const editTopics = search.get('edit') === 'topics';
  const initial = getSettings();
  const [step, setStep] = useState(editTopics ? 1 : 0);
  const [studied, setStudied] = useState<string[]>(initial.studiedTopics);
  const [examDate, setExamDate] = useState(initial.examDate);
  const [answerMode, setAnswerMode] = useState(initial.answerMode);
  const [goal, setGoal] = useState(initial.dailyGoal);
  const topics = TOPICS;

  function finish() {
    updateSettings({
      studiedTopics: studied,
      examDate,
      answerMode,
      dailyGoal: goal,
      onboarded: true,
    });
    navigate('/');
  }

  function saveTopics() {
    updateSettings({ studiedTopics: studied, examDate });
    navigate('/profile');
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-4 py-8">
      <div
        className={cn('mb-8 flex justify-center gap-2', editTopics && 'invisible')}
        aria-hidden="true"
      >
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={cn('h-2 w-8 rounded-full', i <= step ? 'bg-accent' : 'bg-border')}
          />
        ))}
      </div>

      <main className="flex-1 space-y-6">
        {step === 0 && (
          <div className="space-y-6 pt-8 text-center">
            <img src="/favicon.svg" alt="" className="mx-auto size-20" />
            <h1 className="text-3xl font-bold tracking-tight">NetDrill</h1>
            <p className="text-lg text-muted">Learn Cisco IOS commands a few minutes a day.</p>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <h1 className="text-2xl font-semibold tracking-tight">What have you studied?</h1>
            <p className="text-sm text-muted">Daily Review brings in new questions from these.</p>
            <ul className="space-y-2">
              {topics.map((t) => {
                const on = studied.includes(t.id);
                return (
                  <li key={t.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        setStudied(on ? studied.filter((x) => x !== t.id) : [...studied, t.id])
                      }
                      className={cn(
                        'flex w-full items-center gap-3 rounded-xl border-2 p-3 text-left transition-colors duration-150',
                        on ? 'border-accent bg-accent/10' : 'bg-surface hover:border-accent',
                      )}
                    >
                      <span
                        className={cn(
                          'flex size-6 items-center justify-center rounded-md border-2',
                          on && 'border-accent bg-accent text-accent-contrast',
                        )}
                      >
                        {on && <Check className="size-4" aria-hidden="true" />}
                      </span>
                      {t.title}
                    </button>
                  </li>
                );
              })}
            </ul>
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Exam date (optional)</span>
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="block h-11 w-full rounded-lg border bg-surface px-3"
              />
            </label>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <h1 className="text-2xl font-semibold tracking-tight">How do you want to answer?</h1>
            <div role="group" aria-label="Answer mode" className="space-y-2">
              {ANSWER_MODES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  aria-pressed={answerMode === m.value}
                  onClick={() => setAnswerMode(m.value)}
                  className={cn(
                    'block w-full rounded-xl border-2 p-3 text-left transition-colors duration-150',
                    answerMode === m.value
                      ? 'border-accent bg-accent/10'
                      : 'bg-surface hover:border-accent',
                  )}
                >
                  <span className="block font-semibold">{m.label}</span>
                  <span className="block text-sm text-muted">{m.text}</span>
                </button>
              ))}
            </div>
            <div className="space-y-2">
              <p className="font-medium">Daily goal</p>
              <div role="group" aria-label="Daily goal" className="flex gap-2">
                {DAILY_GOAL_CHOICES.map((g) => (
                  <Button
                    key={g}
                    variant={goal === g ? 'default' : 'outline'}
                    aria-pressed={goal === g}
                    onClick={() => setGoal(g)}
                    className="flex-1"
                  >
                    {g}
                  </Button>
                ))}
              </div>
              <p className="text-sm text-muted">answers a day</p>
            </div>
          </div>
        )}
      </main>

      <footer className="sticky bottom-0 flex gap-3 bg-bg pt-6 pb-[env(safe-area-inset-bottom)]">
        {editTopics ? (
          <>
            <Button variant="ghost" className="h-12" onClick={() => navigate('/profile')}>
              Cancel
            </Button>
            <Button
              className="ml-auto h-12 min-w-36 rounded-xl text-base font-semibold"
              onClick={saveTopics}
            >
              Save
            </Button>
          </>
        ) : step === 0 ? (
          <Button variant="ghost" className="h-12" onClick={finish}>
            Skip
          </Button>
        ) : (
          <Button variant="ghost" className="h-12" onClick={() => setStep(step - 1)}>
            Back
          </Button>
        )}
        {!editTopics && (
          <Button
            className="ml-auto h-12 min-w-36 rounded-xl text-base font-semibold"
            onClick={() => (step < 2 ? setStep(step + 1) : finish())}
          >
            {step === 0 ? 'Get started' : step < 2 ? 'Next' : 'Start'}
          </Button>
        )}
      </footer>
    </div>
  );
}
