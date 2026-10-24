import { ArrowLeft, Play } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { prompt, type IosMode } from '@/core/engine';
import { RichText } from '@/components/RichText';
import { Button } from '@/components/ui/button';
import { useLearning } from '@/data/learning';
import { practiceContent } from '@/data/practice';
import { exampleHost, hostPrompt } from '@/features/practice/cli';
import { MasteryBreakdown } from '@/features/practice/Mastery';
import { PromptLine, TerminalBox } from '@/features/practice/ui';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">{title}</h2>
      {children}
    </section>
  );
}

/** Atom page (spec §7.1 Library): syntax, mode, anatomy, example, verify pair, gotchas. */
export function AtomPage() {
  const { atomId = '' } = useParams();
  const content = practiceContent();
  const learning = useLearning();
  const atom = content.atoms.get(atomId);
  if (!atom) return <p className="text-muted">Command not found.</p>;
  const topic = content.topics.find((t) => t.id === atom.topicId);
  const isIos = atom.mode !== undefined && !atom.mode.startsWith('host-');
  const promptText = isIos
    ? prompt({ hostname: exampleHost(atom, topic?.domain), mode: atom.mode as IosMode })
    : hostPrompt(atom.mode);
  const practice = (content.byTopic.get(atom.topicId) ?? []).filter((q) =>
    q.atoms.includes(atom.id),
  ).length;

  return (
    <article aria-labelledby="page-title" className="mx-auto max-w-2xl space-y-6">
      <Link
        to={`/library?topic=${atom.topicId}`}
        className="inline-flex items-center gap-1 text-sm text-muted hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> {topic?.title ?? 'Library'}
      </Link>
      <header className="space-y-2">
        <h1 id="page-title" className="text-2xl font-semibold tracking-tight">
          {atom.title}
        </h1>
        <p className="text-muted">
          <RichText text={atom.purpose.en} />
        </p>
      </header>

      {atom.syntax && (
        <TerminalBox>
          <PromptLine prompt={promptText}>{atom.syntax}</PromptLine>
          {atom.example && atom.example !== atom.syntax && (
            <PromptLine prompt={promptText}>
              <span className="text-[#8b98a5]">e.g.</span> {atom.example}
            </PromptLine>
          )}
        </TerminalBox>
      )}

      {atom.anatomy && (
        <Section title="Anatomy">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-xl border bg-surface p-4 text-sm">
            {atom.anatomy.map((a) => (
              <div key={a.token} className="contents">
                <dt className="font-mono text-accent">{a.token}</dt>
                <dd>
                  <RichText text={a.meaning.en} />
                </dd>
              </div>
            ))}
          </dl>
        </Section>
      )}

      {atom.defaults && (
        <Section title="Default">
          <p className="text-sm">
            <RichText text={atom.defaults.en} />
          </p>
        </Section>
      )}

      {(atom.verifyWith || atom.lookFor) && (
        <Section title="Verify">
          <ul className="space-y-1 text-sm">
            {atom.verifyWith?.map((id) => {
              const v = content.atoms.get(id);
              return v ? (
                <li key={id}>
                  <Link to={`/library/${id}`} className="font-mono text-accent hover:underline">
                    {v.syntax ?? v.title}
                  </Link>
                </li>
              ) : null;
            })}
          </ul>
          {atom.lookFor && (
            <p className="text-sm text-muted">
              Look for: <RichText text={atom.lookFor.en} />
            </p>
          )}
        </Section>
      )}

      {atom.gotchas && atom.gotchas.length > 0 && (
        <Section title="Watch out">
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {atom.gotchas.map((g) => (
              <li key={g.en}>
                <RichText text={g.en} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {atom.platformNotes && atom.platformNotes.length > 0 && (
        <Section title="Platform notes">
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {atom.platformNotes.map((n) => (
              <li key={n.note}>
                <span className="text-muted">{n.platform}:</span> {n.note}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {learning?.mastery.get(atom.id) && (
        <Section title="Your progress">
          <div className="rounded-xl border bg-surface p-4">
            <MasteryBreakdown mastery={learning.mastery.get(atom.id)!} />
          </div>
        </Section>
      )}

      {practice > 0 && (
        <Button asChild className="h-12 w-full rounded-xl text-base font-semibold sm:w-auto">
          <Link to={`/session/${atom.topicId}?atom=${encodeURIComponent(atom.id)}&n=5`}>
            <Play aria-hidden="true" /> Practise this command
          </Link>
        </Button>
      )}
    </article>
  );
}
