import { lazy, Suspense } from 'react';

// The playground pulls in the engine and grammar packs, so it loads on demand.
const PlaygroundPage = lazy(() =>
  import('./PlaygroundPage').then((m) => ({ default: m.PlaygroundPage })),
);

export function LazyPlaygroundPage() {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <PlaygroundPage />
    </Suspense>
  );
}
