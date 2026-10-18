import { ChevronDown, Search } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { CommandAtom } from '@/core/content';
import { practiceContent } from '@/data/practice';

function matches(atom: CommandAtom, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (q === '') return true;
  return [atom.title, atom.syntax ?? '', atom.example ?? '', atom.purpose.en].some((t) =>
    t.toLowerCase().includes(q),
  );
}

/** Library v1 (spec §7.1): command reference by topic, with search. */
export function LibraryPage() {
  const content = practiceContent();
  const [params] = useSearchParams();
  const [query, setQuery] = useState('');
  const only = params.get('topic');
  const topics = content.topics.filter(
    (t) => (content.atomsByTopic.get(t.id)?.length ?? 0) > 0 && (!only || t.id === only),
  );
  const sections = topics
    .map((t) => ({
      topic: t,
      atoms: content.atomsByTopic.get(t.id)!.filter((a) => matches(a, query)),
    }))
    .filter((x) => x.atoms.length > 0);
  const open = only !== null || query.trim() !== '';

  return (
    <section aria-labelledby="page-title" className="space-y-3">
      <h1 id="page-title" className="text-2xl font-semibold tracking-tight">
        Library
      </h1>
      <label className="flex items-center gap-2 rounded-xl border-2 bg-surface px-3 focus-within:border-accent">
        <Search className="size-4 text-muted" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search commands"
          aria-label="Search commands"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="h-11 flex-1 bg-transparent outline-none"
        />
      </label>
      {only && (
        <Link to="/library" className="text-sm text-accent hover:underline">
          Show all topics
        </Link>
      )}
      {sections.length === 0 && (
        <p className="py-8 text-center text-muted">No commands match “{query.trim()}”.</p>
      )}
      {sections.map(({ topic: t, atoms }) => (
        // Closed by default so the page is a short list of topics; open when searching or
        // when one topic is chosen.
        <details key={`${t.id}:${open}`} open={open} className="group rounded-xl border bg-surface">
          <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
            <span className="min-w-0 flex-1 font-semibold">{t.title}</span>
            <span className="text-sm text-muted tabular-nums">{atoms.length}</span>
            <ChevronDown
              className="size-4 text-muted transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <ul className="divide-y border-t">
            {atoms.map((a) => (
              <li key={a.id}>
                <Link to={`/library/${a.id}`} className="block px-4 py-3 hover:bg-border/40">
                  <span className="block font-medium">{a.title}</span>
                  {a.syntax && (
                    <span className="block truncate font-mono text-sm text-muted">{a.syntax}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </section>
  );
}
