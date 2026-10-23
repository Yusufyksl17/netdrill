import type { ReactNode } from 'react';

interface PagePlaceholderProps {
  title: string;
  description: string;
  /** The phase that builds the rest of the page; omit when the page is complete. */
  phase?: string;
  children?: ReactNode;
}

/** Temporary page body used until a section is built in its phase (spec §9). */
export function PagePlaceholder({ title, description, phase, children }: PagePlaceholderProps) {
  return (
    <section aria-labelledby="page-title" className="space-y-6">
      <header className="space-y-1">
        <h1 id="page-title" className="text-2xl font-semibold tracking-tight">
          {title}
        </h1>
        <p className="text-muted">{description}</p>
      </header>
      {phase && (
        <div className="rounded-lg border border-dashed bg-surface p-5 text-sm text-muted">
          Coming in {phase}.
        </div>
      )}
      {children}
    </section>
  );
}
