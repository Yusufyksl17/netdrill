import { lazy, Suspense } from 'react';

// The preview bundles all content and the engine, so it loads on demand.
const ContentPreviewPage = lazy(() =>
  import('./ContentPreviewPage').then((m) => ({ default: m.ContentPreviewPage })),
);

export function LazyContentPreviewPage() {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <ContentPreviewPage />
    </Suspense>
  );
}
