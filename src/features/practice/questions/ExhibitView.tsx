import type { Exhibit, QuestionOf } from '@/core/content';
import { practiceContent } from '@/data/practice';
import { TopologyView } from '../../topology/TopologyView';
import { hostPrompt } from '../cli';
import { TerminalBox } from '../ui';
import { SubItems } from './SubItems';
import type { QuestionViewProps } from './types';

type ExhibitQuestion = QuestionOf<'exhibit'>;

/** One exhibit: a show output, a configuration or a topology (spec §4.4, §4.7). */
export function ExhibitPanel({ exhibit }: { exhibit: Exhibit }) {
  if (exhibit.kind === 'topology') {
    const topo = practiceContent().topologies.get(exhibit.topologyId);
    return topo ? (
      <div className="rounded-xl border bg-surface p-2">
        <TopologyView topology={topo} />
      </div>
    ) : null;
  }
  const title =
    exhibit.kind === 'cli-output'
      ? exhibit.shell
        ? `${exhibit.device}  ${hostPrompt(exhibit.shell)} ${exhibit.command}`
        : `${exhibit.device}# ${exhibit.command}`
      : `${exhibit.device} configuration`;
  return (
    <TerminalBox className="max-h-[28rem] overflow-y-auto p-0 text-[13px] leading-6">
      <div className="sticky top-0 border-b border-white/10 bg-term-bg px-4 py-2 text-term-prompt">
        {title}
      </div>
      {/* Columns matter in IOS output: no wrapping, scroll sideways instead. */}
      <pre className="px-4 py-3 font-mono whitespace-pre">{exhibit.lines.join('\n')}</pre>
    </TerminalBox>
  );
}

/**
 * `exhibit` (spec §4.4): read the output, answer the questions. Exhibits and questions sit side
 * by side on a wide screen, one under the other on a phone.
 */
export function ExhibitView({
  question: q,
  seed,
  result,
  onDraft,
}: QuestionViewProps<ExhibitQuestion>) {
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
      <div className="min-w-0 space-y-3 lg:sticky lg:top-4">
        {q.exhibits.map((e) => (
          <ExhibitPanel key={e.id} exhibit={e} />
        ))}
      </div>
      <SubItems
        items={q.items}
        seed={seed}
        parts={result?.parts}
        onChange={(items) =>
          onDraft(
            items
              ? { response: { type: 'exhibit', items }, answerMode: 'choice', assisted: false }
              : undefined,
          )
        }
      />
    </div>
  );
}
