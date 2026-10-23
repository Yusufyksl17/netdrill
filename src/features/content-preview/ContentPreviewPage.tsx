import { useId, useMemo, useState } from 'react';
import {
  canonicalResponse,
  checkContent,
  commandStart,
  gradeQuestion,
  isGradable,
  isIosContext,
  makeVariant,
  pathLines,
  type CheckReport,
  type ContentBundle,
  type ContentIssue,
  type Question,
  type QuestionOf,
  type QuestionResult,
} from '@/core/content';
import { Button } from '@/components/ui/button';
import { prompt } from '@/core/engine';
import { loadBundledContent } from '@/data/content';
import { cn } from '@/lib/utils';

/** Variants self-graded per template when the page opens (content:check runs 50). */
const PAGE_VARIANTS = 5;

const OUTCOME_CLASS: Record<QuestionResult['outcome'], string> = {
  correct: 'text-success',
  partial: 'text-warning',
  incorrect: 'text-danger',
};

function Badge({ children }: { children: React.ReactNode }) {
  return <span className="rounded border px-1.5 py-0.5 text-xs text-muted">{children}</span>;
}

function Mono({ lines }: { lines: string[] }) {
  return (
    <pre className="overflow-x-auto rounded-md bg-term-bg p-3 font-mono text-sm text-[#e6edf3]">
      {lines.join('\n')}
    </pre>
  );
}

function AnswerView({ q }: { q: Question }) {
  switch (q.type) {
    case 'mcq':
    case 'multi-select':
      return (
        <ul className="space-y-1 text-sm">
          {q.options.map((o) => {
            const right = q.correct.includes(o.id);
            return (
              <li key={o.id} className={cn(right && 'font-medium text-success')}>
                {o.id}) {o.text}
                {right && <span className="sr-only"> (correct)</span>}
                {right && <span aria-hidden="true"> ✓</span>}
              </li>
            );
          })}
        </ul>
      );
    case 'match':
      return (
        <ul className="space-y-1 text-sm">
          {q.pairs.map((p) => (
            <li key={p.left}>
              <span className="font-mono">{p.left}</span> → {p.right}
            </li>
          ))}
          {q.extraRight && <li className="text-muted">Decoys: {q.extraRight.join(', ')}</li>}
        </ul>
      );
    case 'fill-blank':
      return (
        <div className="space-y-2 text-sm">
          <Mono
            lines={q.template.map((l) =>
              l.replace(/\{\{(\d+)\}\}/g, (_, k: string) => `[${q.blanks[k]?.accept[0] ?? '?'}]`),
            )}
          />
          {Object.entries(q.blanks).map(([k, b]) => (
            <p key={k} className="text-muted">
              Blank {k}: accepts {b.accept.join(', ')}
              {b.choices && <> · choices {b.choices.join(', ')}</>}
            </p>
          ))}
        </div>
      );
    case 'order-lines':
      return (
        <div className="space-y-2 text-sm">
          <Mono lines={q.lines} />
          <p className="text-muted">
            Order: {q.blockOrder ?? 'strict'}
            {q.blocks && <> · blocks {q.blocks.map((b) => `[${b.join(',')}]`).join(' ')}</>}
            {q.distractors && <> · not needed: {q.distractors.join(' | ')}</>}
          </p>
        </div>
      );
    case 'type-command':
      return (
        <div className="space-y-2 text-sm">
          <Mono lines={[...pathOf(q), ...q.answer.lines]} />
          <p className="text-muted">
            Order: {q.answer.order}
            {q.answer.alternatives && (
              <> · also accepted: {q.answer.alternatives.map((a) => a.join(' / ')).join(' | ')}</>
            )}
          </p>
        </div>
      );
    case 'exhibit':
    case 'investigate':
      return (
        <div className="space-y-2 text-sm">
          {q.type === 'exhibit' ? (
            q.exhibits.map((e) => (
              <Mono
                key={e.id}
                lines={
                  e.kind === 'topology'
                    ? [`[topology ${e.topologyId}]`]
                    : [e.kind === 'cli-output' ? `${e.device}# ${e.command}` : e.device, ...e.lines]
                }
              />
            ))
          ) : (
            <p className="text-muted">
              {Object.entries(q.devices)
                .map(([d, v]) => `${d}: ${v.outputs.map((o) => o.command).join(', ')}`)
                .join(' · ')}
            </p>
          )}
          <ul className="space-y-1">
            {q.items.map((i) => (
              <li key={i.id}>
                {i.stem} →{' '}
                <span className="font-mono">
                  {i.type === 'short-answer'
                    ? i.accept.join(' / ')
                    : i.correct.map((c) => i.options.find((o) => o.id === c)?.text).join(', ')}
                </span>
              </li>
            ))}
          </ul>
        </div>
      );
    default:
      return <p className="text-sm text-muted">Preview for {q.type} comes in a later phase.</p>;
  }
}

/** The way from the terminal's start into the answer's mode (D-CMD-01). */
function pathOf(q: QuestionOf<'type-command'>): string[] {
  return isIosContext(q.context) ? pathLines(q.context) : [];
}

function TryCommand({ q }: { q: QuestionOf<'type-command'> }) {
  const id = useId();
  const [input, setInput] = useState('');
  // Graded only when the learner asks for it, never while they are still typing.
  const [result, setResult] = useState<QuestionResult>();
  const lineCount = pathOf(q).length + q.answer.lines.length;
  const multiLine = lineCount > 1;

  function check() {
    if (input.trim() === '') return;
    setResult(gradeQuestion(q, { type: 'type-command', input }));
  }

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="sr-only">
        Your answer
      </label>
      <div className="rounded-md bg-term-bg p-3 font-mono text-sm text-[#e6edf3]">
        <span className="text-term-prompt">
          {isIosContext(q.context) ? prompt(commandStart(q.context)) : q.context?.prompt}
        </span>
        <textarea
          id={id}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setResult(undefined);
          }}
          onKeyDown={(e) => {
            // Enter checks a one-line answer; multi-line answers use Ctrl+Enter or the button.
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || (!multiLine && !e.shiftKey))) {
              e.preventDefault();
              check();
            }
          }}
          rows={Math.max(1, lineCount)}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder={multiLine ? 'One command per line' : 'Type the command'}
          // A visible field: an unfocused borderless box on the dark terminal was easy to miss.
          className="mt-1 w-full resize-y rounded border border-white/30 bg-white/5 px-2 py-1 placeholder:text-[#8b98a5] focus-visible:outline-2 focus-visible:outline-accent"
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" onClick={check} disabled={input.trim() === ''}>
          Check
        </Button>
        <p role="status" className="text-sm">
          {result?.command &&
            (result.outcome === 'correct' ? (
              <span className="font-semibold text-success">✓ Correct</span>
            ) : (
              <>
                <span className={cn('font-semibold', OUTCOME_CLASS[result.outcome])}>
                  {result.outcome === 'partial' ? 'Almost' : 'Not yet'}
                </span>
                {result.command.iosMessage && (
                  <span className="font-mono text-muted"> · {result.command.iosMessage.text}</span>
                )}
              </>
            ))}
        </p>
      </div>
    </div>
  );
}

function QuestionCard({ question }: { question: Question }) {
  const [attempt, setAttempt] = useState(0);
  const hasParams = Object.keys(question.params ?? {}).length > 0;
  const variant = useMemo(() => makeVariant(question, attempt).question, [question, attempt]);
  const self = isGradable(variant)
    ? gradeQuestion(variant, canonicalResponse(variant)).outcome
    : undefined;
  const typed = variant.type === 'type-command';

  // Only the task is shown up front; the answer and the authoring details are one tap away.
  return (
    <li className="space-y-3 rounded-lg border bg-surface p-4">
      <p className="font-medium">{variant.stem}</p>
      {typed && <TryCommand key={attempt} q={variant} />}
      {(variant.type === 'mcq' || variant.type === 'multi-select') && (
        <ul className="space-y-1 text-sm">
          {variant.options.map((o) => (
            <li key={o.id}>
              {o.id}) {o.text}
            </li>
          ))}
        </ul>
      )}
      <details className="text-sm">
        <summary className="cursor-pointer text-muted">Answer and details</summary>
        <div className="mt-3 space-y-3">
          <AnswerView q={variant} />
          <p className="text-muted">{variant.explanation.en}</p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="text-xs break-all text-muted">{question.id}</code>
            <Badge>{question.type}</Badge>
            <Badge>L{question.level}</Badge>
            <Badge>{question.status}</Badge>
            {variant.context?.model && <Badge>{variant.context.model}</Badge>}
          </div>
          {self && (
            <p>
              Self-grade: <span className={cn('font-semibold', OUTCOME_CLASS[self])}>{self}</span>
            </p>
          )}
        </div>
      </details>
      {hasParams && (
        <Button variant="outline" size="sm" onClick={() => setAttempt((a) => a + 1)}>
          New variant
        </Button>
      )}
    </li>
  );
}

let cachedPreview:
  { bundle: ContentBundle; report: CheckReport; errors: ContentIssue[] } | undefined;

/** Content plus its check report, computed once per page load. */
function previewData() {
  if (!cachedPreview) {
    const { bundle, issues } = loadBundledContent();
    const report = checkContent(bundle, { variants: PAGE_VARIANTS });
    const errors = [...issues, ...report.issues].filter((i) => i.severity === 'error');
    cachedPreview = { bundle, report, errors };
  }
  return cachedPreview;
}

/** Developer page: browse the seed content and check that it grades itself (spec §9, Phase 2). */
export function ContentPreviewPage() {
  const { bundle, report, errors } = previewData();

  const topics = bundle.topics.filter((t) => bundle.questions.some((q) => q.item.topicId === t.id));
  const [topicId, setTopicId] = useState(topics[0]?.id);
  // Easiest first: L1 recognition, then L2, then typed commands.
  const questions = bundle.questions
    .filter((q) => q.item.topicId === topicId)
    .map((q) => q.item)
    .sort((a, b) => a.level - b.level || a.id.localeCompare(b.id));

  return (
    <section aria-labelledby="page-title" className="space-y-6">
      <header className="space-y-1">
        <h1 id="page-title" className="text-2xl font-semibold tracking-tight">
          Content preview
        </h1>
        <p className="text-muted">
          Developer view of the seed questions. The real practice screen comes in Phase 3.
        </p>
      </header>

      <div className="rounded-lg border bg-surface p-4 text-sm">
        <p>
          {bundle.questions.length} questions · {bundle.atoms.length} command atoms ·{' '}
          {bundle.misconceptions.length} misconceptions · {bundle.topics.length} topics
        </p>
        {errors.length === 0 ? (
          <p className="mt-1 font-medium text-success">
            Every item grades itself correct ({report.variantsChecked} variants checked).
          </p>
        ) : (
          <div className="mt-1 text-danger">
            <p className="font-medium">{errors.length} content errors:</p>
            <ul className="list-disc pl-5">
              {errors.slice(0, 20).map((e, i) => (
                <li key={i}>
                  {e.where}: {e.message}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div role="group" aria-label="Topic" className="flex flex-wrap gap-2">
        {topics.map((t) => (
          <Button
            key={t.id}
            variant={t.id === topicId ? 'default' : 'outline'}
            aria-pressed={t.id === topicId}
            onClick={() => setTopicId(t.id)}
          >
            {t.title} ({bundle.questions.filter((q) => q.item.topicId === t.id).length})
          </Button>
        ))}
      </div>

      <ul className="space-y-4">
        {questions.map((q) => (
          <QuestionCard key={q.id} question={q} />
        ))}
      </ul>
    </section>
  );
}
