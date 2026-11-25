import { Check, ListOrdered, RotateCcw, TerminalSquare, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { labSpec, type CliContext, type LabQuestion, type SubResponse } from '@/core/content';
import {
  completeLine,
  defaultGrammar,
  helpAt,
  linesToConfig,
  type DeviceModel,
} from '@/core/engine';
import { Lab, LAB_START_MODE } from '@/core/sim';
import { keySound, warmKeySound } from '@/app/keySound';
import { prefersTokens, useSettings } from '@/app/settings';
import { practiceContent } from '@/data/practice';
import { cn } from '@/lib/utils';
import { TopologyView } from '../../topology/TopologyView';
import { promptsFor } from '../cli';
import { PromptLine, TerminalBox } from '../ui';
import { seededShuffle } from './shuffle';
import { SubItems } from './SubItems';
import type { QuestionViewProps } from './types';

/**
 * `config-lab` and `troubleshoot-lab` (spec §4.4, §7.2): configure the devices of a small
 * topology, then Check. Each task is graded on the final device state, so any valid way of
 * reaching the goal passes. On a PC the learner types in a terminal per device (abbreviations,
 * Tab, `?`, show commands); on a phone Guided mode turns each task into "put the lines in order"
 * (D-P7-04). A troubleshoot lab first states the symptom and asks for the root cause.
 */

type Mode = 'terminal' | 'guided';

interface LogEntry {
  prompt?: string;
  input?: string;
  lines: string[];
  error?: { message: string; caret?: number };
}

function configContext(device: string, model: DeviceModel): CliContext {
  return { device, mode: 'global', prompt: `${device}(config)#`, model };
}

export function LabView(props: QuestionViewProps<LabQuestion>) {
  const { question: q, result } = props;
  const [mode, setMode] = useState<Mode>(() => (prefersTokens() ? 'guided' : 'terminal'));
  const [rootCause, setRootCause] = useState<SubResponse>();
  const checked = result !== undefined;
  const topo = practiceContent().topologies.get(q.topologyId);
  const devices = Object.keys(q.devices);
  const [device, setDevice] = useState(devices[0]!);

  function switchMode(next: Mode) {
    if (next === mode) return;
    props.onDraft(undefined);
    setMode(next);
  }

  const troubleshoot = q.type === 'troubleshoot-lab' ? q : undefined;

  return (
    <div className="space-y-4">
      {troubleshoot && (
        <p className="rounded-lg border-l-4 border-warning bg-warning/10 px-3 py-2 text-sm">
          <span className="font-semibold">Symptom: </span>
          {troubleshoot.symptom}
        </p>
      )}
      {!checked && (
        <div role="group" aria-label="Lab mode" className="flex gap-2">
          {(
            [
              ['terminal', 'Terminal', TerminalSquare],
              ['guided', 'Guided', ListOrdered],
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
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start">
        <div className="min-w-0 space-y-3">
          {topo && (
            <div className="rounded-xl border bg-surface p-2">
              <TopologyView
                className="[&_svg]:mx-auto [&_svg]:max-h-72 lg:[&_svg]:max-h-96"
                topology={topo}
                selected={mode === 'terminal' ? device : undefined}
                selectable={mode === 'terminal' ? devices : []}
                onSelect={mode === 'terminal' ? setDevice : undefined}
              />
            </div>
          )}
          {mode === 'terminal' && (
            <Terminal {...props} device={device} onDevice={setDevice} rootCause={rootCause} />
          )}
        </div>
        {/* On a phone the tasks come first, above the diagram and the terminal (design review
            #3); on a wide screen they sit in the right column. */}
        <div className="contents lg:block lg:min-w-0 lg:space-y-4">
          {troubleshoot?.rootCause && (
            <SubItems
              items={[troubleshoot.rootCause]}
              seed={props.seed}
              parts={result?.parts}
              onChange={(answers) => setRootCause(answers?.[troubleshoot.rootCause!.id])}
            />
          )}
          {mode === 'guided' ? (
            <Guided {...props} rootCause={rootCause} />
          ) : (
            <div className="order-first min-w-0 lg:order-none">
              <TaskList q={q} parts={result?.parts} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Pass/fail mark of a task after Check. */
function Mark({ outcome }: { outcome?: string }) {
  if (outcome === 'correct')
    return <Check className="mt-0.5 size-5 shrink-0 text-success" aria-label="Done" />;
  if (outcome !== undefined)
    return <X className="mt-0.5 size-5 shrink-0 text-danger" aria-label="Not done" />;
  return (
    <span
      aria-hidden="true"
      className="mt-1 size-4 shrink-0 rounded-full border-2 border-muted/60"
    />
  );
}

/** A task's model answer, per device, with the prompts IOS would show. */
function ModelAnswer({ q, task }: { q: LabQuestion; task: LabQuestion['tasks'][number] }) {
  return (
    <TerminalBox className="text-sm leading-6">
      {task.solution.map((s, i) => {
        // From the start of the terminal (`R1>`), so the way into config mode is part of it.
        const lines = [...linesToConfig(LAB_START_MODE), ...s.lines];
        const ctx: CliContext = {
          device: s.device,
          mode: LAB_START_MODE,
          prompt: `${s.device}>`,
          model: q.devices[s.device]!.model as DeviceModel,
        };
        const prompts = promptsFor(lines, ctx);
        return (
          <div key={i}>
            {lines.map((line, n) => (
              <PromptLine key={n} prompt={prompts[n] ?? ''}>
                {line}
              </PromptLine>
            ))}
          </div>
        );
      })}
    </TerminalBox>
  );
}

function TaskList({ q, parts }: { q: LabQuestion; parts?: Record<string, string> }) {
  return (
    <section aria-label="Tasks" className="space-y-3">
      <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">Tasks</h2>
      <ol className="space-y-3">
        {q.tasks.map((t) => {
          const outcome = parts?.[t.id];
          return (
            <li key={t.id} className="space-y-2">
              <p className="flex items-start gap-2">
                <Mark outcome={outcome} />
                <span>{t.text}</span>
              </p>
              {outcome !== undefined && outcome !== 'correct' && <ModelAnswer q={q} task={t} />}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// ---------- Terminal mode ----------

function Terminal({
  question: q,
  result,
  onDraft,
  device,
  onDevice,
  rootCause,
}: QuestionViewProps<LabQuestion> & {
  device: string;
  onDevice: (d: string) => void;
  rootCause?: SubResponse;
}) {
  const settings = useSettings();
  const topologies = practiceContent().topologies;
  const spec = useMemo(() => labSpec(q, topologies.get(q.topologyId)), [q, topologies]);
  const [lab, setLab] = useState(() => new Lab(spec, defaultGrammar()));
  const [logs, setLogs] = useState<Record<string, LogEntry[]>>({});
  const [typed, setTyped] = useState<Record<string, string[]>>({});
  const [current, setCurrent] = useState('');
  const [help, setHelp] = useState<string[]>();
  const [assisted, setAssisted] = useState(false);
  const [recall, setRecall] = useState<number>();
  const input = useRef<HTMLInputElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const inputId = useId();
  const checked = result !== undefined;
  const devices = Object.keys(q.devices);
  const history = typed[device] ?? [];

  useEffect(() => {
    const el = screen.current;
    if (el) el.scrollTop = el.scrollHeight;
    // Keep the command line in view as the output grows (Joseph): the page scrolls with it, and
    // the input's scroll margin keeps it above the sticky Check bar.
    if (Object.keys(logs).length > 0 || help) {
      input.current?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [logs, device, help]);

  useEffect(() => {
    if (!prefersTokens()) input.current?.focus();
  }, [device]);

  // Publish the answer whenever it changes (typed lines, root cause, help used).
  useEffect(() => {
    const any = Object.values(typed).some((l) => l.length > 0);
    onDraft(
      any
        ? {
            response: { type: q.type, devices: typed, rootCause },
            answerMode: 'lab',
            assisted,
          }
        : undefined,
    );
    // onDraft is a state setter of the player; the answer only changes with these.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed, rootCause, assisted, q.type]);

  const opts = {
    grammar: defaultGrammar(),
    mode: lab.mode(device),
    model: lab.model(device) as DeviceModel,
  };

  function run(text: string) {
    const prompt = lab.prompt(device);
    const out = lab.run(device, text);
    const next = { ...logs };
    next[device] = [
      ...(next[device] ?? []),
      { prompt, input: text, lines: out.lines, error: out.error },
    ];
    for (const [d, lines] of Object.entries(out.elsewhere)) {
      next[d] = [...(next[d] ?? []), { lines }];
    }
    setLogs(next);
    if (text.trim() !== '') setTyped({ ...typed, [device]: [...history, text.trim()] });
    setCurrent('');
    setHelp(undefined);
    setRecall(undefined);
  }

  function tab() {
    const r = completeLine(current, opts);
    if (r.completed) {
      setCurrent(r.line);
      setHelp(undefined);
    } else if (r.candidates.length > 1) setHelp(r.candidates);
    else return;
    setAssisted(true);
  }

  function question() {
    const list = helpAt(current, opts);
    setHelp(list.length > 0 ? list : ['% Unrecognized command']);
    setAssisted(true);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (checked) return;
    keySound(e);
    if (e.key === 'Enter') {
      e.preventDefault();
      run(current);
    } else if (e.key === 'Tab' && settings.cliHelp && !e.shiftKey) {
      e.preventDefault();
      tab();
    } else if (e.key === '?' && settings.cliHelp) {
      e.preventDefault();
      question();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (history.length === 0) return;
      e.preventDefault();
      const at =
        e.key === 'ArrowUp'
          ? Math.max(0, (recall ?? history.length) - 1)
          : Math.min(history.length, (recall ?? history.length) + 1);
      setRecall(at);
      setCurrent(history[at] ?? '');
    }
  }

  function startOver() {
    setLab(new Lab(spec, defaultGrammar()));
    setLogs({});
    setTyped({});
    setCurrent('');
    setHelp(undefined);
    input.current?.focus();
  }

  const shown = logs[device] ?? [];
  const here = lab.prompt(device);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Device" className="flex flex-wrap gap-2">
          {devices.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === device}
              onClick={() => {
                onDevice(id);
                setCurrent('');
                setHelp(undefined);
                setRecall(undefined);
              }}
              className={cn(
                'rounded-full border-2 px-4 py-1.5 text-sm font-semibold transition-colors duration-150',
                id === device
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'text-muted hover:text-text',
              )}
            >
              {id}
            </button>
          ))}
        </div>
        {!checked && Object.keys(typed).length > 0 && (
          <button
            type="button"
            onClick={startOver}
            className="ml-auto flex items-center gap-1 text-sm text-muted hover:text-text"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" /> Start over
          </button>
        )}
      </div>
      <TerminalBox className="p-0 text-[13px] leading-6">
        <div
          ref={screen}
          onClick={() => input.current?.focus()}
          className="max-h-[26rem] min-h-48 cursor-text overflow-auto px-4 py-3"
        >
          {shown.length === 0 && (
            <p className="text-[#8b98a5]">
              You are at {device}&gt;. Start with <span className="text-[#e6edf3]">enable</span>.
              Show commands work too.
            </p>
          )}
          {shown.map((e, i) => (
            <LogView key={i} entry={e} />
          ))}
          {!checked && (
            <div className="flex min-h-6 items-center gap-2">
              <label htmlFor={inputId} className="shrink-0 text-term-prompt select-none">
                {here}
              </label>
              <input
                id={inputId}
                ref={input}
                value={current}
                onChange={(e) => {
                  setCurrent(e.target.value);
                  setHelp(undefined);
                }}
                onKeyDown={onKeyDown}
                onFocus={warmKeySound}
                autoCapitalize="off"
                autoCorrect="off"
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="go"
                aria-label={`Command on ${device}`}
                className="min-w-0 flex-1 scroll-mb-32 bg-transparent text-[#e6edf3] caret-term-prompt outline-none"
              />
            </div>
          )}
          {help && (
            <div aria-live="polite" className="text-[#8b98a5]">
              {help.map((h) => (
                <div key={h} className="whitespace-pre">{`  ${h}`}</div>
              ))}
            </div>
          )}
        </div>
      </TerminalBox>
      {!checked && prefersTokens() && settings.cliHelp && (
        <div className="flex gap-2">
          {(['Tab', '?'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                if (k === 'Tab') tab();
                else question();
                input.current?.focus();
              }}
              className="rounded-lg border bg-surface px-3 py-1.5 font-mono text-sm"
            >
              {k}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function LogView({ entry }: { entry: LogEntry }) {
  return (
    <div className="mb-1">
      {entry.input !== undefined && (
        <div className="whitespace-pre-wrap">
          <span className="text-term-prompt select-none">{entry.prompt} </span>
          {entry.input}
        </div>
      )}
      {entry.error && (
        <>
          {entry.error.caret !== undefined && (
            <div className="whitespace-pre text-danger" aria-hidden="true">
              {' '.repeat((entry.prompt?.length ?? 0) + 1 + entry.error.caret)}^
            </div>
          )}
          <div className="whitespace-pre-wrap">{entry.error.message}</div>
        </>
      )}
      {entry.lines.length > 0 && (
        <pre className="font-mono whitespace-pre">{entry.lines.join('\n')}</pre>
      )}
    </div>
  );
}

// ---------- Guided mode ----------

interface Step {
  key: string;
  taskId: string;
  device: string;
  /** Solution lines (the number of lines to place). */
  lines: string[];
  pool: { id: number; text: string }[];
}

function Guided({
  question: q,
  seed,
  result,
  onDraft,
  rootCause,
}: QuestionViewProps<LabQuestion> & { rootCause?: SubResponse }) {
  const steps = useMemo<Step[]>(
    () =>
      q.tasks.flatMap((t) =>
        [...new Set(t.solution.map((s) => s.device))].map((device, i) => {
          const lines = t.solution.filter((s) => s.device === device).flatMap((s) => s.lines);
          // Wrong lines go with the task's first device.
          const decoys = i === 0 ? (t.distractors ?? []) : [];
          return {
            key: `${t.id}|${device}`,
            taskId: t.id,
            device,
            lines,
            pool: seededShuffle([...lines, ...decoys], seed + i).map((text, id) => ({ id, text })),
          };
        }),
      ),
    [q, seed],
  );
  const [chosen, setChosen] = useState<Record<string, number[]>>({});
  const checked = result !== undefined;

  useEffect(() => {
    const ready = steps.every((s) => (chosen[s.key]?.length ?? 0) === s.lines.length);
    const devices: Record<string, string[]> = {};
    for (const s of steps) {
      const lines = (chosen[s.key] ?? []).map((i) => s.pool[i]!.text);
      (devices[s.device] ??= []).push(...linesToConfig(LAB_START_MODE), ...lines, 'end');
    }
    onDraft(
      ready
        ? { response: { type: q.type, devices, rootCause }, answerMode: 'ordered', assisted: false }
        : undefined,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen, rootCause, steps, q.type]);

  return (
    <ol className="space-y-5" aria-label="Tasks">
      {q.tasks.map((t) => {
        const outcome = result?.parts?.[t.id];
        const taskSteps = steps.filter((s) => s.taskId === t.id);
        return (
          <li key={t.id} className="space-y-2">
            <p className="flex items-start gap-2 font-medium">
              <Mark outcome={outcome} />
              <span>{t.text}</span>
            </p>
            {taskSteps.map((s) => {
              const picked = chosen[s.key] ?? [];
              const lines = picked.map((i) => s.pool[i]!.text);
              const prompts = promptsFor(
                lines,
                configContext(s.device, q.devices[s.device]!.model as DeviceModel),
              );
              const set = (next: number[]) => setChosen({ ...chosen, [s.key]: next });
              return (
                <div key={s.key} className="space-y-2">
                  <TerminalBox className="text-sm leading-6">
                    {picked.length === 0 && <PromptLine prompt={prompts[0] ?? ''} />}
                    {picked.map((i, n) => (
                      <button
                        key={i}
                        type="button"
                        disabled={checked}
                        onClick={() => set(picked.filter((c) => c !== i))}
                        aria-label={`Remove: ${s.pool[i]!.text}`}
                        className="block w-full rounded px-1 text-left enabled:hover:bg-white/10"
                      >
                        <PromptLine prompt={prompts[n] ?? ''}>{s.pool[i]!.text}</PromptLine>
                      </button>
                    ))}
                  </TerminalBox>
                  {!checked && (
                    <div role="group" aria-label={`Lines for ${s.device}`} className="grid gap-2">
                      {s.pool.map(({ id, text }) =>
                        picked.includes(id) ? null : (
                          <button
                            key={id}
                            type="button"
                            disabled={picked.length >= s.lines.length}
                            onClick={() => set([...picked, id])}
                            className="rounded-xl border-2 bg-surface px-4 py-2 text-left font-mono text-sm transition-colors duration-150 hover:border-accent disabled:opacity-40"
                          >
                            {text}
                          </button>
                        ),
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {outcome !== undefined && outcome !== 'correct' && <ModelAnswer q={q} task={t} />}
          </li>
        );
      })}
    </ol>
  );
}
