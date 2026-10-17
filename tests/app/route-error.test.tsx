import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Fresh modules per test: a started reload is remembered for the life of the page.
let chunk: typeof import('@/app/chunkReload');
let RouteError: typeof import('@/app/RouteError').RouteError;

const reload = vi.fn();

beforeEach(async () => {
  vi.resetModules();
  chunk = await import('@/app/chunkReload');
  ({ RouteError } = await import('@/app/RouteError'));
  sessionStorage.clear();
  reload.mockClear();
  vi.stubGlobal('location', { ...window.location, reload });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Throws({ error }: { error: Error }): never {
  throw error;
}

function renderWith(error: Error) {
  const router = createMemoryRouter([
    { path: '/', errorElement: <RouteError />, element: <Throws error={error} /> },
  ]);
  render(<RouterProvider router={router} />);
}

const chunkError = () =>
  new TypeError(
    'Failed to fetch dynamically imported module: https://netdrill.vercel.app/assets/TopicPage-D9UbyxVb.js',
  );

describe('stale chunks after a deploy', () => {
  it('recognises chunk-load errors from each browser', () => {
    expect(chunk.isChunkLoadError(chunkError())).toBe(true);
    expect(chunk.isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(chunk.isChunkLoadError(new Error('error loading dynamically imported module'))).toBe(
      true,
    );
    expect(chunk.isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false);
  });

  it('reloads once, then not again within the guard time (no loop)', () => {
    expect(chunk.reloadOnce(1_000_000)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(chunk.reloadOnce(1_010_000)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(chunk.reloadOnce(1_100_000)).toBe(true);
  });

  it('a failed chunk reloads the page by itself', () => {
    renderWith(chunkError());
    expect(reload).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Updating…')).toBeInTheDocument();
  });

  it('if it fails again right after, a friendly screen offers Reload', () => {
    sessionStorage.setItem('netdrill.chunkReloadAt', String(Date.now()));
    renderWith(chunkError());
    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'A new version is ready' })).toBeInTheDocument();
    screen.getByRole('button', { name: 'Reload' }).click();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('other errors show a friendly screen, not the raw error', () => {
    renderWith(new Error('boom'));
    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
    expect(screen.queryByText(/boom/)).not.toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
  });
});
