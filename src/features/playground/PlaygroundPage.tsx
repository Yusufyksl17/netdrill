import { useId, useMemo, useState } from 'react';
import {
  defaultGrammar,
  ERROR_FEEDBACK,
  grade,
  MODES,
  prompt,
  runSession,
  type CliState,
  type CommandAnswer,
  type DeviceModel,
  type GradeResult,
  type IosMode,
  type SessionLine,
} from '@/core/engine';
import { cn } from '@/lib/utils';

const MODELS: { id: DeviceModel; label: string }[] = [
  { id: 'c2960', label: 'Catalyst 2960 (L2 switch)' },
  { id: 'c3560', label: 'Catalyst 3560 (L3 switch, ISL + 802.1Q)' },
  { id: 'c3650', label: 'Catalyst 3650 (L3 switch)' },
  { id: 'isr2911', label: 'ISR 2911 (router)' },
  { id: 'isr4321', label: 'ISR 4321 (router)' },
];

const START_MODES: IosMode[] = ['user-exec', 'priv-exec', 'global'];

const EXAMPLE = [
  'en',
  'conf t',
  'vlan 10',
  'name SALES',
  'int g0/1',
  'sw mo tr',
  'switchport trunk allowed vlan 10, 20',
  'vtp mode transparent',
  'do sh vlan br',
].join('\n');

const fieldClass =
  'w-full rounded-md border bg-surface px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-accent';

function startState(model: DeviceModel, mode: IosMode): CliState {
  return { hostname: model.startsWith('isr') ? 'R1' : 'SW1', mode };
}

function LineView({ line }: { line: SessionLine }) {
  const p = prompt(line.before);
  return (
    <li className="space-y-1 border-b border-white/10 py-2 last:border-b-0">
      {/* The typed line and its ^ marker scroll together, so the marker stays under the token. */}
      <div className="overflow-x-auto whitespace-pre">
        <div>
          <span className="text-term-prompt">{p}</span> {line.text}
        </div>
        {line.error?.echo !== undefined && line.error.caret !== undefined && (
          <div aria-hidden="true" className="text-[#f87171]">
            {' '.repeat(p.length + 1 + line.error.caret)}^
          </div>
        )}
      </div>
      {line.error ? (
        <p className="text-[#f87171]">
          {line.error.message} <span className="text-[#8b98a5]">[{line.error.errorClass}]</span>
        </p>
      ) : (
        <p className="text-[#2dd4bf]">
          → {line.parsed?.normalized ?? line.text}
          {line.after.mode !== line.before.mode && (
            <span className="text-[#8b98a5]"> · now in {MODES[line.after.mode].name}</span>
          )}
        </p>
      )}
      {line.misconceptionIds.length > 0 && (
        <p className="text-[#fbbf24]">Misconception: {line.misconceptionIds.join(', ')}</p>
      )}
    </li>
  );
}

function GradeView({ result }: { result: GradeResult | { error: string } }) {
  if ('error' in result) return <p className="text-sm text-danger">{result.error}</p>;
  const color =
    result.outcome === 'correct'
      ? 'text-success'
      : result.outcome === 'partial'
        ? 'text-warning'
        : 'text-danger';
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      <dt className="text-muted">Outcome</dt>
      <dd className={cn('font-semibold', color)}>{result.outcome}</dd>
      {result.errorClass && (
        <>
          <dt className="text-muted">Error class</dt>
          <dd>
            {result.errorClass}{' '}
            <span className="text-muted">— {ERROR_FEEDBACK[result.errorClass]}</span>
          </dd>
        </>
      )}
      <dt className="text-muted">Expected</dt>
      <dd className="font-mono">{result.expected.join(' / ')}</dd>
      <dt className="text-muted">You typed</dt>
      <dd className="font-mono">{result.normalizedInput.join(' / ') || '—'}</dd>
      {result.diff && (
        <>
          <dt className="text-muted">Differences</dt>
          <dd className="font-mono">
            {result.diff
              .map((d) => `line ${d.line + 1}: "${d.got ?? '—'}" → "${d.expected ?? '—'}"`)
              .join('; ')}
          </dd>
        </>
      )}
      {result.misconceptionIds && result.misconceptionIds.length > 0 && (
        <>
          <dt className="text-muted">Misconceptions</dt>
          <dd>{result.misconceptionIds.join(', ')}</dd>
        </>
      )}
    </dl>
  );
}

/** Example expected answer that parses from each start mode. */
const EXPECTED_PLACEHOLDER: Partial<Record<IosMode, string>> = {
  'user-exec': 'enable\nconfigure terminal\nvlan 10\nname SALES',
  'priv-exec': 'configure terminal\nvlan 10\nname SALES',
};

/** Developer page for trying the command engine (spec §9, Phase 1). */
export function PlaygroundPage() {
  const ids = { model: useId(), mode: useId(), input: useId(), expected: useId(), order: useId() };
  const [model, setModel] = useState<DeviceModel>('c2960');
  const [startMode, setStartMode] = useState<IosMode>('user-exec');
  const [input, setInput] = useState(EXAMPLE);
  const [expected, setExpected] = useState('');
  const [order, setOrder] = useState<CommandAnswer['order']>('mode-aware');

  const grammar = defaultGrammar();
  const start = useMemo(() => startState(model, startMode), [model, startMode]);
  const session = useMemo(
    () => runSession(input, start, { grammar, model }),
    [input, start, grammar, model],
  );
  const result = useMemo(() => {
    if (expected.trim() === '') return undefined;
    try {
      return grade(
        {
          input,
          start,
          answer: {
            lines: expected.split('\n').filter((l) => l.trim()),
            order,
            allowExtra: 'navigation',
          },
        },
        { grammar, model },
      );
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [input, expected, order, start, grammar, model]);

  return (
    <section aria-labelledby="page-title" className="space-y-6">
      <header className="space-y-1">
        <h1 id="page-title" className="text-2xl font-semibold tracking-tight">
          Engine playground
        </h1>
        <p className="text-muted">
          Type IOS commands, one per line. Each line is parsed like IOS: abbreviations are expanded,
          the mode is tracked, and errors show the IOS message.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor={ids.model} className="text-sm font-medium">
            Device model
          </label>
          <select
            id={ids.model}
            className={fieldClass}
            value={model}
            onChange={(e) => setModel(e.target.value as DeviceModel)}
          >
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor={ids.mode} className="text-sm font-medium">
            Start in
          </label>
          <select
            id={ids.mode}
            className={fieldClass}
            value={startMode}
            onChange={(e) => setStartMode(e.target.value as IosMode)}
          >
            {START_MODES.map((m) => (
              <option key={m} value={m}>
                {prompt({ hostname: start.hostname, mode: m })} — {MODES[m].name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor={ids.input} className="text-sm font-medium">
          Commands
        </label>
        <textarea
          id={ids.input}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={9}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="w-full rounded-md bg-term-bg p-3 font-mono text-sm text-[#e6edf3] focus-visible:outline-2 focus-visible:outline-accent"
        />
      </div>

      <div className="rounded-lg bg-term-bg p-4 font-mono text-sm text-[#e6edf3]">
        <h2 className="sr-only">Result per line</h2>
        {session.lines.length === 0 ? (
          <p className="text-[#8b98a5]">Nothing typed yet.</p>
        ) : (
          <ol>
            {session.lines.map((l, i) => (
              <LineView key={i} line={l} />
            ))}
          </ol>
        )}
        <p className="mt-2 text-[#8b98a5]">
          Final prompt: <span className="text-term-prompt">{prompt(session.final)}</span>
        </p>
      </div>

      <section aria-labelledby="grade-title" className="space-y-3 rounded-lg border bg-surface p-4">
        <h2 id="grade-title" className="text-lg font-semibold">
          Grade against an expected answer
        </h2>
        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <div className="space-y-1">
            <label htmlFor={ids.expected} className="text-sm font-medium">
              Expected answer (one command per line, from the same start)
            </label>
            <textarea
              id={ids.expected}
              value={expected}
              onChange={(e) => setExpected(e.target.value)}
              rows={3}
              placeholder={EXPECTED_PLACEHOLDER[startMode] ?? 'vlan 10\nname SALES'}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className={cn(fieldClass, 'font-mono')}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor={ids.order} className="text-sm font-medium">
              Order rule
            </label>
            <select
              id={ids.order}
              className={fieldClass}
              value={order}
              onChange={(e) => setOrder(e.target.value as CommandAnswer['order'])}
            >
              <option value="mode-aware">mode-aware</option>
              <option value="strict">strict</option>
              <option value="any">any</option>
            </select>
          </div>
        </div>
        {result ? (
          <GradeView result={result} />
        ) : (
          <p className="text-sm text-muted">Type an expected answer to see the grade.</p>
        )}
        <p role="status" className="sr-only">
          {result && !('error' in result)
            ? `Outcome: ${result.outcome}${result.errorClass ? `, ${result.errorClass}` : ''}`
            : ''}
        </p>
      </section>
    </section>
  );
}
