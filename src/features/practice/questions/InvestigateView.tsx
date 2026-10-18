import { ListTree } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { QuestionOf } from '@/core/content';
import { runShow, type ShowResult } from '@/core/diagnose/investigate';
import { completeLine, defaultGrammar, helpAt, type DeviceModel } from '@/core/engine';
import { keySound, warmKeySound } from '@/app/keySound';
import { prefersTokens } from '@/app/settings';
import { practiceContent } from '@/data/practice';
import { cn } from '@/lib/utils';
import { TopologyView } from '../../topology/TopologyView';
import { TerminalBox } from '../ui';
import { SubItems } from './SubItems';
import type { QuestionViewProps } from './types';

type InvestigateQuestion = QuestionOf<'investigate'>;

interface Entry {
  device: string;
  input: string;
  result: ShowResult;
}

/**
 * `investigate` (spec §4.4, §7.2): tap a device, run show commands on it, answer the questions.
 * On PC the learner types (abbreviations, Tab, `?` and `| include` work); on a phone the
 * device's commands are also offered as a menu. Exploring is free: help here is not "assisted".
 */
export function InvestigateView({
  question: q,
  seed,
  result,
  onDraft,
}: QuestionViewProps<InvestigateQuestion>) {
  const topo = practiceContent().topologies.get(q.topologyId);
  const devices = Object.keys(q.devices);
  const [device, setDevice] = useState(q.startDevice);
  const [log, setLog] = useState<Entry[]>([]);
  const [current, setCurrent] = useState('');
  const [help, setHelp] = useState<string[]>();
  const [menu, setMenu] = useState(() => prefersTokens());
  const [recall, setRecall] = useState<number>();
  const input = useRef<HTMLInputElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const info = q.devices[device]!;
  const opts = {
    grammar: defaultGrammar(),
    mode: 'priv-exec' as const,
    model: info.model as DeviceModel,
  };
  const shown = log.filter((e) => e.device === device);
  const typedHere = shown.map((e) => e.input);

  useEffect(() => {
    const el = screen.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [log, device, help]);

  function run(text: string) {
    if (text.trim() === '') return;
    setLog([
      ...log,
      { device, input: text.trim(), result: runShow(text, info, { grammar: opts.grammar }) },
    ]);
    setCurrent('');
    setHelp(undefined);
    setRecall(undefined);
  }

  function select(id: string) {
    setDevice(id);
    setCurrent('');
    setHelp(undefined);
    setRecall(undefined);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    keySound(e);
    if (e.key === 'Enter') {
      e.preventDefault();
      run(current);
    } else if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      const r = completeLine(current, opts);
      if (r.completed) {
        setCurrent(r.line);
        setHelp(undefined);
      } else if (r.candidates.length > 1) setHelp(r.candidates);
    } else if (e.key === '?') {
      e.preventDefault();
      const list = helpAt(current, opts);
      setHelp(list.length > 0 ? list : ['% Unrecognized command']);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      // Command history of this device, like the IOS up arrow.
      if (typedHere.length === 0) return;
      e.preventDefault();
      const at =
        e.key === 'ArrowUp'
          ? Math.max(0, (recall ?? typedHere.length) - 1)
          : Math.min(typedHere.length, (recall ?? typedHere.length) + 1);
      setRecall(at);
      setCurrent(typedHere[at] ?? '');
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start">
      <div className="min-w-0 space-y-3">
        {topo && (
          <div className="rounded-xl border bg-surface p-2">
            <TopologyView
              topology={topo}
              selected={device}
              selectable={devices}
              onSelect={select}
            />
            <p className="pb-1 text-center text-xs text-muted">Tap a device to open its terminal</p>
          </div>
        )}
        <div role="group" aria-label="Device" className="flex flex-wrap gap-2">
          {devices.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === device}
              onClick={() => select(id)}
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
        <TerminalBox className="p-0 text-[13px] leading-6">
          <div
            ref={screen}
            onClick={() => input.current?.focus()}
            className="max-h-[22rem] min-h-40 cursor-text overflow-auto px-4 py-3"
          >
            {shown.length === 0 && (
              <p className="text-[#8b98a5]">
                Type a show command, e.g. <span className="text-[#e6edf3]">show ip protocols</span>
              </p>
            )}
            {shown.map((e, i) => (
              <EntryView key={i} entry={e} />
            ))}
            <div className="flex min-h-6 items-center gap-2">
              <label htmlFor="show-input" className="shrink-0 text-term-prompt select-none">
                {device}#
              </label>
              <input
                id="show-input"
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
                className="min-w-0 flex-1 bg-transparent text-[#e6edf3] caret-term-prompt outline-none"
              />
            </div>
            {help && (
              <div aria-live="polite" className="text-[#8b98a5]">
                {help.map((h) => (
                  <div key={h} className="whitespace-pre">{`  ${h}`}</div>
                ))}
              </div>
            )}
          </div>
        </TerminalBox>
        <div className="space-y-2">
          <button
            type="button"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
            className="flex items-center gap-1.5 text-sm text-muted hover:text-text"
          >
            <ListTree className="size-4" aria-hidden="true" />
            {menu ? 'Hide command list' : `Commands on ${device}`}
          </button>
          {menu && (
            <div role="group" aria-label={`Commands on ${device}`} className="flex flex-wrap gap-2">
              {info.outputs.map((o) => (
                <button
                  key={o.command}
                  type="button"
                  onClick={() => run(o.command)}
                  className="rounded-lg border bg-surface px-3 py-2 text-left font-mono text-sm hover:border-accent"
                >
                  {o.command}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <SubItems
        items={q.items}
        seed={seed}
        parts={result?.parts}
        onChange={(items) =>
          onDraft(
            items
              ? { response: { type: 'investigate', items }, answerMode: 'choice', assisted: false }
              : undefined,
          )
        }
      />
    </div>
  );
}

function EntryView({ entry }: { entry: Entry }) {
  const { result } = entry;
  const prompt = `${entry.device}#`;
  return (
    <div className="mb-2">
      <div className="whitespace-pre-wrap">
        <span className="text-term-prompt select-none">{prompt} </span>
        {entry.input}
      </div>
      {result.kind === 'output' && (
        <pre className="font-mono whitespace-pre">
          {result.lines.length > 0 ? result.lines.join('\n') : ' '}
        </pre>
      )}
      {result.kind === 'error' && (
        <>
          {result.caret !== undefined && (
            <div className="whitespace-pre text-danger" aria-hidden="true">
              {' '.repeat(prompt.length + 1 + result.caret)}^
            </div>
          )}
          <div>{result.message}</div>
        </>
      )}
      {result.kind === 'no-output' && (
        <div className="text-warning">
          This scenario has no output for that command. Try:
          {result.available.map((c) => (
            <div key={c} className="text-[#e6edf3]">{`  ${c}`}</div>
          ))}
        </div>
      )}
      {result.kind === 'read-only' && (
        <div className="text-warning">Only show commands work in this scenario.</div>
      )}
    </div>
  );
}
