import { lazy, Suspense, type ComponentType } from 'react';

/**
 * A page that loads on demand. Pages that need the content packs or the engine use this, so
 * the first load stays small (spec §8.11).
 */
export function lazyPage(load: () => Promise<ComponentType>): ComponentType {
  const Page = lazy(() => load().then((component) => ({ default: component })));
  return function LazyPage() {
    return (
      <Suspense fallback={<p className="p-4 text-muted">Loading…</p>}>
        <Page />
      </Suspense>
    );
  };
}
