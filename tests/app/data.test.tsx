import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from '@/app/routes';
import { updateSettings } from '@/app/settings';
import { db, recordAttempt } from '@/data/db';
import { buildExport, eraseDevice, importData } from '@/data/export';

const OPTS = { timeout: 5000 };

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

async function answer(questionId: string) {
  await recordAttempt({
    questionId,
    questionRev: 1,
    answeredAt: new Date().toISOString(),
    outcome: 'correct',
    rating: 3,
    answerMode: 'typed',
    hintsUsed: 0,
    guessed: false,
  });
}

beforeEach(async () => {
  await db.attempts.clear();
  updateSettings({ onboarded: true });
});

describe('data export and import (spec §8.5)', () => {
  it('exports every answer without the sync flag, and imports it back once', async () => {
    await answer('vlans.a');
    await answer('vlans.b');
    const file = await buildExport();
    expect(file.app).toBe('NetDrill');
    expect(file.attempts).toHaveLength(2);
    expect(file.attempts[0]).not.toHaveProperty('synced');
    expect(file.settings.onboarded).toBe(true);

    await eraseDevice();
    expect(await db.attempts.count()).toBe(0);
    expect(await importData(JSON.stringify(file))).toEqual({ added: 2, skipped: 0 });
    expect(await importData(JSON.stringify(file))).toEqual({ added: 0, skipped: 2 });
    expect(await db.attempts.where('synced').equals(0).count()).toBe(2);
  });

  it('refuses a file that is not a NetDrill export', async () => {
    await expect(importData('hello')).rejects.toThrow('not a NetDrill data file');
    await expect(importData('{"app":"NetDrill","format":1,"attempts":[{"id":1}]}')).rejects.toThrow(
      'damaged',
    );
    expect(await db.attempts.count()).toBe(0);
  });
});

describe('Profile account and data sections', () => {
  it('says sign-in is not set up when the app has no Supabase keys', async () => {
    renderAt('/profile');
    expect(await screen.findByText('Sign-in is not set up yet.', {}, OPTS)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download my data/ })).toBeInTheDocument();
    expect(screen.queryByText(/Coming in/)).not.toBeInTheDocument();
  });

  it('erases progress on this device only after a confirmation', async () => {
    await answer('vlans.a');
    renderAt('/profile');
    await userEvent.click(
      await screen.findByRole('button', { name: /Erase progress on this device/ }, OPTS),
    );
    expect(await db.attempts.count()).toBe(1);
    await userEvent.click(screen.getByRole('button', { name: 'Erase' }));
    expect(await screen.findByText('Progress on this device was erased.')).toBeInTheDocument();
    expect(await db.attempts.count()).toBe(0);
  });

  it('imports a data file from the button', async () => {
    await answer('vlans.a');
    const file = await buildExport();
    await db.attempts.clear();
    renderAt('/profile');
    const input = await screen.findByLabelText('NetDrill data file', {}, OPTS);
    await userEvent.upload(
      input,
      new File([JSON.stringify(file)], 'netdrill.json', { type: 'application/json' }),
    );
    expect(await screen.findByText('Imported 1 answer.')).toBeInTheDocument();
  });

  it('the privacy page says what is stored and how to delete it', async () => {
    renderAt('/privacy');
    expect(await screen.findByRole('heading', { name: 'Privacy' }, OPTS)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'With an account' })).toBeInTheDocument();
    expect(screen.getByText(/EU \(Frankfurt\)/)).toBeInTheDocument();
    expect(screen.getAllByText(/Delete account/).length).toBeGreaterThan(0);
  });
});
