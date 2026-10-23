import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { routes } from '@/app/routes';
import { updateSettings } from '@/app/settings';
import { db, recordAttempt } from '@/data/db';
import type { NewRemoteAttempt, SyncApi } from '@/data/sync';

/** A fake Supabase: auth with a 6-digit code, the sync API and the delete function. */
const server = vi.hoisted(() => {
  type Listener = (event: string, session: unknown) => void;
  const state = {
    rows: [] as (NewRemoteAttempt & { created_at: string })[],
    session: null as null | { user: { id: string; email: string } },
    listeners: [] as Listener[],
    sentTo: '',
    deleted: false,
  };
  const emit = (event: string) => state.listeners.forEach((l) => l(event, state.session));
  const client = {
    auth: {
      async signInWithOtp({ email }: { email: string }) {
        state.sentTo = email;
        return { error: null };
      },
      async verifyOtp({ email, token }: { email: string; token: string }) {
        if (token !== '123456' || email !== state.sentTo)
          return { error: { message: 'Token has expired or is invalid', code: 'otp_expired' } };
        state.session = { user: { id: 'user-1', email } };
        emit('SIGNED_IN');
        return { error: null };
      },
      async getSession() {
        return { data: { session: state.session } };
      },
      onAuthStateChange(l: Listener) {
        state.listeners.push(l);
        return { data: { subscription: { unsubscribe() {} } } };
      },
      async signOut() {
        state.session = null;
        emit('SIGNED_OUT');
        return { error: null };
      },
    },
    async rpc(name: string) {
      if (name === 'delete_my_account') {
        state.rows = [];
        state.deleted = true;
      }
      return { error: null };
    },
  };
  return { state, client };
});

vi.mock('@/data/supabase', () => ({
  supabaseConfigured: true,
  AUTH_STORAGE_KEY: 'netdrill.auth',
  hasStoredSession: () => false,
  getClient: () => Promise.resolve(server.client),
  remoteApi: (): SyncApi => ({
    async insertAttempts(rows) {
      for (const r of rows)
        if (!server.state.rows.some((x) => x.id === r.id))
          server.state.rows.push({ ...r, created_at: new Date().toISOString() });
    },
    async pullAttempts() {
      return [];
    },
    async getSettings() {
      return null;
    },
    async putSettings() {},
  }),
}));

const OPTS = { timeout: 5000 };

beforeAll(async () => {
  await db.attempts.clear();
  await db.kv.clear();
  updateSettings({ onboarded: true });
});

describe('email-code sign-in, sync and account deletion (spec §8.5)', () => {
  it('signs in with the emailed code, pushes guest progress, and deletes the account', async () => {
    await recordAttempt({
      questionId: 'vlans.a',
      questionRev: 1,
      answeredAt: new Date().toISOString(),
      outcome: 'correct',
      rating: 3,
      answerMode: 'typed',
      hintsUsed: 0,
      guessed: false,
    });
    const router = createMemoryRouter(routes, { initialEntries: ['/profile'] });
    render(<RouterProvider router={router} />);

    await userEvent.type(await screen.findByLabelText('Email', {}, OPTS), 'joseph@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Send sign-in email' }));
    expect(await screen.findByText('joseph@example.com')).toBeInTheDocument();

    // A wrong code explains itself.
    await userEvent.type(screen.getByLabelText('Code from the email'), '000000');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('wrong or has expired');

    await userEvent.clear(screen.getByLabelText('Code from the email'));
    await userEvent.type(screen.getByLabelText('Code from the email'), '123 456');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText(/Signed in as/, {}, OPTS)).toBeInTheDocument();

    // Guest progress went to the account.
    await waitFor(() => expect(server.state.rows).toHaveLength(1));
    expect(await screen.findByText('Synced just now')).toBeInTheDocument();
    expect((await db.attempts.toArray())[0]!.synced).toBe(1);

    // Delete needs a second click; progress on this device stays, unsynced again.
    await userEvent.click(screen.getByRole('button', { name: /Delete account/ }));
    expect(server.state.deleted).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Delete for good' }));
    await waitFor(() => expect(server.state.deleted).toBe(true));
    expect(await screen.findByRole('button', { name: 'Send sign-in email' })).toBeInTheDocument();
    expect(await db.attempts.count()).toBe(1);
    expect((await db.attempts.toArray())[0]!.synced).toBe(0);
  });
});
