import { Delete, Keyboard, Puzzle } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { commandStart, isIosContext, pathLines, type QuestionOf } from '@/core/content';
import { completeLine, defaultGrammar, helpAt, runSession, type DeviceModel } from '@/core/engine';
import { buildChips, chipsToInput, NEWLINE, type Chip } from '@/core/practice/tokens';
import { keySound, warmKeySound } from '@/app/keySound';
import { prefersTokens, useSettings } from '@/app/settings';
import { practiceContent } from '@/data/practice';
import { cn } from '@/lib/utils';
import { commandPrompts } from '../cli';
import { PromptLine, TerminalBox } from '../ui';
import type { QuestionViewProps } from './types';

type TypeQuestion = QuestionOf<'type-command'>;
type Mode = 'type' | 'tokens';

/** Keys that are awkward on a phone keyboard (spec §4.4 type-command, phone option a). */
const QUICK_KEYS = ['Tab', '?', '-', '/', '.', ','] as const;

/**
 * `type-command` (spec §4.4): a mini terminal at the right prompt, or the token builder.
 * Nothing is graded while typing; Enter (or Check) submits.
 */
export function TypeCommandView(props: QuestionViewProps<TypeQuestion>) {
  const settings = useSettings();
  const [mode, setMode] = useState<Mode>(() =>
    settings.answerMode === 'tokens' || (settings.answerMode === 'auto' && prefersTokens())
      ? 'tokens'
      : 'type',
  );
  const checked = props.result !== undefined;

  function switchMode(next: Mode) {
    if (next === mode) return;
    props.onDraft(undefined);
    setMode(next);
  }

  return (
    <div className="space-y-3">
      {!checked && (
        <div role="group" aria-label="Answer mode" className="flex gap-2">
          {(
            [
              ['type', 'Type', Keyboard],
              ['tokens', 'Tokens', Puzzle],
            ] as const
          ).map(([m, label, Icon]) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => switchMode(m)}
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors duration-150',
                mode === m
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'text-muted hover:text-text',
              )}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      )}
      {mode === 'type' ? (
        <Terminal {...props} cliHelp={settings.cliHelp} />
      ) : (
        <TokenBuilder {...props} />
      )}
    </div>
  );
}

function Terminal({
  question: q,
  result,
  onDraft,
  onSubmit,
  cliHelp,
}: QuestionViewProps<TypeQuestion> & { cliHelp: boolean }) {
  const [done, setDone] = useState<string[]>([]);
  const [current, setCurrent] = useState('');
  const [help, setHelp] = useState<string[]>();
  const [assisted, setAssisted] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const checked = result !== undefined;
  // From `R1>` most answers take several lines (enable, configure terminal …, D-CMD-01).
  const multi =
    (isIosContext(q.context) ? pathLines(q.context).length : 0) + q.answer.lines.length > 1;
  const prompts = commandPrompts(done, q.context);
  const here = prompts[done.length] ?? q.context?.prompt ?? '';

  useEffect(() => {
    input.current?.focus();
  }, []);

  /** Grammar options at the current line (mode after the lines already entered). */
  function resolveOpts() {
    if (!isIosContext(q.context)) return undefined;
    const session = runSession(done.join('\n'), commandStart(q.context), {
      grammar: defaultGrammar(),
      model: q.context.model as DeviceModel | undefined,
    });
    return {
      grammar: defaultGrammar(),
      mode: session.final.mode,
      model: q.context.model as DeviceModel | undefined,
    };
  }

  function publish(lines: string[], cur: string, usedHelp: boolean) {
    const text = [...lines, cur].filter((l) => l.trim() !== '').join('\n');
    onDraft(
      text === ''
        ? undefined
        : {
            response: { type: 'type-command', input: text, assisted: usedHelp },
            answerMode: 'typed',
            assisted: usedHelp,
          },
    );
  }

  function tab() {
    const opts = resolveOpts();
    if (!opts) return;
    const r = completeLine(current, opts);
    if (r.completed) {
      setCurrent(r.line);
      setHelp(undefined);
    } else if (r.candidates.length > 1) {
      setHelp(r.candidates);
    } else return;
    setAssisted(true);
    publish(done, r.line, true);
  }

  function question() {
    const opts = resolveOpts();
    if (!opts) return;
    const list = helpAt(current, opts);
    setHelp(list.length > 0 ? list : ['% Unrecognized command']);
    setAssisted(true);
    publish(done, current, true);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (checked) return;
    keySound(e);
    if (e.key === 'Tab' && cliHelp && !e.shiftKey) {
      e.preventDefault();
      tab();
    } else if (e.key === '?' && cliHelp) {
      e.preventDefault();
      question();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      setHelp(undefined);
      if (!multi || current.trim() === '') {
        if ([...done, current].some((l) => l.trim() !== '')) onSubmit();
        return;
      }
      const next = [...done, current];
      setDone(next);
      setCurrent('');
      publish(next, '', assisted);
    } else if (e.key === 'Backspace' && current === '' && done.length > 0) {
      // Step back into the previous line, like editing a multi-line answer.
      e.preventDefault();
      const prev = done.at(-1)!;
      setDone(done.slice(0, -1));
      setCurrent(prev);
    }
  }

  function quickKey(key: (typeof QUICK_KEYS)[number]) {
    if (key === 'Tab') tab();
    else if (key === '?') question();
    else {
      const next = current + key;
      setCurrent(next);
      publish(done, next, assisted);
    }
    input.current?.focus();
  }

  const touch = prefersTokens();
  return (
    <div className="space-y-2">
      <TerminalBox
        className={cn(
          'cursor-text',
          checked && (result.outcome === 'correct' ? 'ring-2 ring-success' : 'ring-2 ring-danger'),
        )}
      >
        <div onClick={() => input.current?.focus()}>
          {done.map((line, i) => (
            <PromptLine key={i} prompt={prompts[i] ?? ''}>
              {line}
            </PromptLine>
          ))}
          <div className="flex min-h-7 items-center gap-2">
            <label htmlFor="cli-input" className="shrink-0 text-term-prompt select-none">
              {here}
            </label>
            <input
              id="cli-input"
              ref={input}
              value={current}
              readOnly={checked}
              onChange={(e) => {
                setCurrent(e.target.value);
                setHelp(undefined);
                publish(done, e.target.value, assisted);
              }}
              onKeyDown={onKeyDown}
              onFocus={warmKeySound}
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint={multi ? 'enter' : 'go'}
              aria-label="Command"
              className="min-w-0 flex-1 bg-transparent text-[#e6edf3] caret-term-prompt outline-none"
            />
          </div>
          {help && (
            <div aria-live="polite" className="mt-1 text-[#8b98a5]">
              {help.map((h) => (
                <div key={h}>{`  ${h}`}</div>
              ))}
            </div>
          )}
        </div>
      </TerminalBox>
      {!checked && (
        <div className="flex flex-wrap items-center gap-2">
          {touch &&
            QUICK_KEYS.filter((k) => cliHelp || (k !== 'Tab' && k !== '?')).map((k) => (
              <button
                key={k}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => quickKey(k)}
                className="min-w-10 rounded-lg border bg-surface px-3 py-1.5 font-mono text-sm"
              >
                {k}
              </button>
            ))}
          {multi && <span className="text-xs text-muted">Enter = next line</span>}
          {assisted && <span className="text-xs text-warning">Help used</span>}
        </div>
      )}
    </div>
  );
}

function TokenBuilder({ question: q, seed, result, onDraft }: QuestionViewProps<TypeQuestion>) {
  const chips = useMemo(
    () => buildChips(q.answer.lines, practiceContent().tokenPool.get(q.topicId) ?? [], seed),
    [q, seed],
  );
  const [chosen, setChosen] = useState<Chip[]>([]);
  const checked = result !== undefined;
  // The way into the answer's mode is typed for you; the chips build the command (D-CMD-01).
  const path = useMemo(() => (isIosContext(q.context) ? pathLines(q.context) : []), [q]);
  const text = chipsToInput(chosen);
  const lines = [...path, ...(text === '' ? [] : text.split('\n'))];
  const prompts = commandPrompts(lines, q.context);
  const endsWithBreak = chosen.at(-1)?.text === NEWLINE;

  function update(next: Chip[]) {
    setChosen(next);
    const input = chipsToInput(next);
    onDraft(
      input === ''
        ? undefined
        : {
            response: { type: 'type-command', input: [...path, input].join('\n') },
            answerMode: 'tokens',
            assisted: false,
          },
    );
  }

  return (
    <div className="space-y-4">
      <TerminalBox
        className={cn(
          checked && (result.outcome === 'correct' ? 'ring-2 ring-success' : 'ring-2 ring-danger'),
        )}
      >
        {lines.map((line, i) => (
          <PromptLine key={i} prompt={prompts[i] ?? ''}>
            {line}
          </PromptLine>
        ))}
        {(text === '' || endsWithBreak) && <PromptLine prompt={prompts[lines.length] ?? ''} />}
      </TerminalBox>
      {!checked && (
        <div className="space-y-3">
          <div role="group" aria-label="Tokens" className="flex flex-wrap gap-2">
            {chips.map((chip) => {
              const used = chosen.some((c) => c.id === chip.id);
              return (
                <button
                  key={chip.id}
                  type="button"
                  disabled={used}
                  onClick={() => update([...chosen, chip])}
                  aria-label={chip.text === NEWLINE ? 'New line' : chip.text}
                  className={cn(
                    'rounded-lg border-2 border-b-4 bg-surface px-3 py-1.5 font-mono text-sm transition-all duration-150 hover:border-accent active:translate-y-0.5',
                    used && 'invisible',
                  )}
                >
                  {chip.text}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => update(chosen.slice(0, -1))}
            disabled={chosen.length === 0}
            className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm text-muted disabled:opacity-40"
          >
            <Delete className="size-4" aria-hidden="true" /> Undo
          </button>
        </div>
      )}
    </div>
  );
}
