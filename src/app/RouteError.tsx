import { RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useRouteError } from 'react-router';
import { Button } from '@/components/ui/button';
import { isChunkLoadError, reloadOnce, reloadPending } from './chunkReload';

/**
 * Error screen for every route, instead of React Router's raw error page. A chunk that fails
 * to load after a new deploy reloads the page once by itself (see `chunkReload.ts`).
 */
export function RouteError() {
  const error = useRouteError();
  const update = isChunkLoadError(error);
  // The router may render this twice; the second render must not undo the first one's reload.
  const [reloading] = useState(() => update && (reloadPending() || reloadOnce()));

  useEffect(() => {
    if (!update) console.error(error);
  }, [error, update]);

  if (reloading) return <p className="p-8 text-center text-muted">Updating…</p>;
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">
        {update ? 'A new version is ready' : 'Something went wrong'}
      </h1>
      <p className="text-muted">
        {update ? 'Reload the page to continue.' : 'Reload the page, or go back to Home.'}
      </p>
      <Button
        className="h-12 min-w-40 rounded-xl text-base"
        onClick={() => window.location.reload()}
      >
        <RefreshCw aria-hidden="true" /> Reload
      </Button>
      <Link to="/" reloadDocument className="text-sm text-accent hover:underline">
        Back to Home
      </Link>
    </div>
  );
}
