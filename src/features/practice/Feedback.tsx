import { ChevronDown, Flame } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { isIosContext, pathLines, type QuestionResult } from '@/core/content';
import { ERROR_FEEDBACK, valueDiffLines } from '@/core/engine';
import { RichText } from '@/components/RichText';
import { Button } from '@/components/ui/button';
import { practiceContent, type PracticeQuestion } from '@/data/practice';
import { cn } from '@/lib/utils';
import { commandPrompts, promptsFor } from './cli';
import { PromptLine, TerminalBox } from './ui';

const HEADLINES = {
  correct: ['Correct!', 'Nice!', 'Well done!', 'Spot on!'],
  partial: ['Almost!'],
  incorrect: ['Not quite'],
} as const;

const REPO_ISSUES = 'https://github.com/Yusufyksl17/netdrill/issues/new';

interface FeedbackProps {
  question: PracticeQuestion;
  result: QuestionResult;
  /** The learner's own typed text (type-command). */
  typed?: string;
  /** Correct answers in a row, this one included. */
  combo: number;
  seed: number;
  guessed: boolean;
  /** The learner pressed "I don't know": show the answer kindly, nothing was wrong. */
  dontKnow?: boolean;
  /** Exam review: the question was skipped or time ran out. Shown like "I don't know". */
  unanswered?: boolean;
  /** Label of the button that moves on. */
  continueLabel?: string;
  onGuessed?: (guessed: boolean) => void;
  onContinue: () => void;
}

/** Prompts for lines of this question: a typing question's terminal starts in user EXEC. */
function promptsOf(q: PracticeQuestion, lines: string[]): string[] {
  return q.type === 'type-command'
    ? commandPrompts(lines, q.context)
    : promptsFor(lines, q.context);
}

/** Correct answer of a question, as terminal lines (only for answers that are commands). */
function answerLines(q: PracticeQuestion, dontKnow: boolean): string[] | undefined {
  switch (q.type) {
    case 'type-command':
      // From the terminal's start (`R1>`), with the way into the mode (D-CMD-01).
      return [...(isIosContext(q.context) ? pathLines(q.context) : []), ...q.answer.lines];
    case 'order-lines':
      // Shown in the question itself after a Check; nothing was placed after "I don't know".
      return dontKnow ? q.lines : undefined;
    case 'fill-blank':
      return q.template.map((l) =>
        l.replace(/\{\{(\d+)\}\}/g, (_, k: string) => q.blanks[k]?.accept[0] ?? ''),
      );
    default:
      return undefined;
  }
}

/** The `^` marker under the line IOS rejected (spec App. E). */
function IosError({
  q,
  typed,
  result,
}: {
  q: PracticeQuestion;
  typed: string;
  result: QuestionResult;
}) {
  const msg = result.command?.iosMessage;
  if (!msg) return null;
  const lines = typed.split('\n').filter((l) => l.trim() !== '');
  const line = lines[msg.line] ?? '';
  const prompt = promptsOf(q, lines)[msg.line] ?? '';
  return (
    <TerminalBox className="text-sm leading-6">
      <PromptLine prompt={prompt}>{line}</PromptLine>
      {msg.caretColumn !== undefined && (
        <div className="whitespace-pre text-danger" aria-hidden="true">
          {' '.repeat(prompt.length + 1 + msg.caretColumn)}^
        </div>
      )}
      <div className="text-[#e6edf3]">{msg.text}</div>
    </TerminalBox>
  );
}

/**
 * Feedback after Check (spec §3.5), short by default: the verdict, the right answer and one
 * line on why. "Why?" opens the explanation, the command anatomy and how to verify.
 */
export function Feedback({
  question: q,
  result,
  typed,
  combo,
  seed,
  guessed,
  dontKnow: gaveUp = false,
  unanswered = false,
  continueLabel = 'Continue',
  onGuessed,
  onContinue,
}: FeedbackProps) {
  const dontKnow = gaveUp || unanswered;
  const [open, setOpen] = useState(false);
  const content = practiceContent();
  const { outcome } = result;
  const options = HEADLINES[outcome];
  const headline = unanswered
    ? 'Not answered'
    : dontKnow
      ? 'Here’s the answer'
      : options[seed % options.length]!;

  const command = result.command;
  const misconception = command?.misconceptionIds
    ?.map((id) => content.misconceptions.get(id)?.feedback.en)
    .find(Boolean);
  // The IOS message already says what is wrong with a line; the generic text is for the rest.
  const errorLine =
    misconception ??
    (command?.errorClass && outcome !== 'correct' && !command.iosMessage
      ? ERROR_FEEDBACK[command.errorClass]
      : undefined);
  // Which value differs: a look-alike such as `LAN1O` for `LAN10` is easy to miss.
  const valueLines =
    !misconception && errorLine && command?.errorClass === 'wrong-value'
      ? valueDiffLines(command.diff)
      : [];
  const lines = answerLines(q, dontKnow);
  const showAnswer = outcome !== 'correct' && lines;
  // Abbreviations are expanded so the learner sees the full form (spec §3.5).
  const fullForm =
    outcome === 'correct' &&
    command &&
    typed !== undefined &&
    command.normalizedInput.join('\n').toLowerCase() !==
      typed
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .join('\n')
        .toLowerCase()
      ? command.normalizedInput
      : undefined;
  const atoms = q.atoms.map((id) => content.atoms.get(id)).filter((a) => a !== undefined);

  const tone = {
    correct: 'border-success bg-success/10 text-success',
    partial: 'border-warning bg-warning/10 text-warning',
    incorrect: 'border-danger bg-danger/10 text-danger',
  }[dontKnow ? 'partial' : outcome];

  return (
    <section
      aria-label="Feedback"
      className={cn(
        'animate-in slide-in-from-bottom-4 fade-in border-t-4 bg-surface duration-200',
        tone.split(' ')[0],
      )}
    >
      <div className="mx-auto max-w-2xl space-y-3 px-4 py-4">
        <div className="flex items-center gap-3">
          <p role="status" className={cn('text-xl font-bold', tone.split(' ')[2])}>
            {headline}
          </p>
          {outcome === 'correct' && combo >= 3 && (
            <span className="flex items-center gap-1 rounded-full bg-warning/15 px-2.5 py-0.5 text-sm font-semibold text-warning">
              <Flame className="size-4" aria-hidden="true" /> {combo} in a row
            </span>
          )}
        </div>

        {gaveUp && (
          <p className="text-sm text-muted">Saved to Review → Don’t know. It comes back soon.</p>
        )}
        {dontKnow && q.type === 'match' && (
          <ul className="space-y-1 text-sm">
            {q.pairs.map((p) => (
              <li key={p.left}>
                <span className="font-mono text-accent">{p.left}</span> → {p.right}
              </li>
            ))}
          </ul>
        )}
        {typed !== undefined && outcome !== 'correct' && !dontKnow && (
          <IosError q={q} typed={typed} result={result} />
        )}
        {outcome === 'correct' && command?.recovered && (
          <p className="text-sm text-muted">
            {command.recovered === 'path'
              ? 'IOS rejected a line on the way, and you typed it again. That costs nothing.'
              : 'IOS rejected your first try, and you fixed it. Right, but it comes back sooner.'}
          </p>
        )}
        {errorLine && (
          <p className="text-sm">
            <RichText text={errorLine} />
          </p>
        )}
        {valueLines.map((l) => (
          <p key={l} className="text-sm font-medium">
            <RichText text={l} />
          </p>
        ))}

        {showAnswer && (
          <div className="space-y-1">
            <p className="text-sm font-medium text-success">Correct answer</p>
            <TerminalBox className="text-sm leading-6">
              {lines.map((l, i) => (
                <PromptLine key={i} prompt={promptsOf(q, lines)[i] ?? ''}>
                  {l}
                </PromptLine>
              ))}
            </TerminalBox>
          </div>
        )}
        {fullForm && (
          <div className="space-y-1">
            <p className="text-sm text-muted">Full form</p>
            <TerminalBox className="text-sm leading-6">
              {fullForm.map((l, i) => (
                <PromptLine key={i} prompt={promptsOf(q, fullForm)[i] ?? ''}>
                  {l}
                </PromptLine>
              ))}
            </TerminalBox>
          </div>
        )}
        {outcome !== 'correct' && !open && (
          <p className="text-sm text-muted">
            <RichText text={q.explanation.en} />
          </p>
        )}

        {open && (
          <div className="space-y-3 text-sm">
            {outcome === 'correct' && (
              <p>
                <RichText text={q.explanation.en} />
              </p>
            )}
            {atoms.map((atom) => (
              <div key={atom.id} className="space-y-1.5 rounded-lg border p-3">
                <Link
                  to={`/library/${atom.id}`}
                  className="font-medium text-accent hover:underline"
                >
                  {atom.title}
                </Link>
                {atom.syntax && <p className="font-mono text-xs text-muted">{atom.syntax}</p>}
                {atom.anatomy && (
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                    {atom.anatomy.map((a) => (
                      <div key={a.token} className="contents">
                        <dt className="font-mono text-accent">{a.token}</dt>
                        <dd className="text-muted">
                          <RichText text={a.meaning.en} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
                {atom.verifyWith?.map((v) => {
                  const verify = content.atoms.get(v);
                  return verify?.syntax ? (
                    <p key={v} className="text-muted">
                      Verify: <span className="font-mono text-text">{verify.syntax}</span>
                    </p>
                  ) : null;
                })}
              </div>
            ))}
            <a
              href={`${REPO_ISSUES}?title=${encodeURIComponent(`Problem in ${q.id}`)}&body=${encodeURIComponent(`Question: ${q.id} (rev ${q.rev})\n\nWhat is wrong:\n`)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-xs text-muted underline"
            >
              Report a problem
            </a>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="text-muted"
          >
            Why? <ChevronDown className={cn('transition-transform', open && 'rotate-180')} />
          </Button>
          {onGuessed && outcome === 'correct' && (
            <label className="flex items-center gap-2 text-sm text-muted">
              <input
                type="checkbox"
                checked={guessed}
                onChange={(e) => onGuessed(e.target.checked)}
                className="size-4 accent-[var(--accent)]"
              />
              I guessed
            </label>
          )}
          <Button
            autoFocus
            onClick={onContinue}
            className="ml-auto h-12 min-w-36 rounded-xl text-base font-semibold"
          >
            {continueLabel}
          </Button>
        </div>
      </div>
    </section>
  );
}
