import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { parseAuthHash } from '@/app/authLink';
import { routes } from '@/app/routes';
import type { SyncApi } from '@/data/sync';

const fake = vi.hoisted(() => {
  type Listener = (event: string, session: unknown) => void;
  const state = { session: null as unknown, listeners: [] as Listener[], setWith: '' };
  const client = {
    auth: {
      async getSession() {
        return { data: { session: state.session } };
      },
      onAuthStateChange(l: Listener) {
        state.listeners.push(l);
        return { data: { subscription: { unsubscribe() {} } } };
      },
      async setSession({ access_token }: { access_token: string; refresh_token: string }) {
        state.setWith = access_token;
        state.session = { user: { id: 'user-1', email: 'joseph@example.com' } };
        state.listeners.forEach((l) => l('SIGNED_IN', state.session));
        return { error: null };
      },
    },
  };
  return { state, client };
});

vi.mock('@/app/authLink', async (orig) => ({
  ...(await orig<typeof import('@/app/authLink')>()),
  pendingAuthLink: { kind: 'session', accessToken: 'AT', refreshToken: 'RT' },
}));

vi.mock('@/data/supabase', () => ({
  supabaseConfigured: true,
  AUTH_STORAGE_KEY: 'netdrill.auth',
  hasStoredSession: () => false,
  getClient: () => Promise.resolve(fake.client),
  remoteApi: (): SyncApi => ({
    insertAttempts: async () => {},
    pullAttempts: async () => [],
    getSettings: async () => null,
    putSettings: async () => {},
  }),
}));

describe('sign-in link (D-P6-09)', () => {
  it('reads the session or the error from the URL hash', () => {
    expect(
      parseAuthHash('#access_token=a.b.c&expires_in=3600&refresh_token=r1&type=magiclink'),
    ).toEqual({ kind: 'session', accessToken: 'a.b.c', refreshToken: 'r1' });
    expect(
      parseAuthHash(
        '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
      ),
    ).toEqual({ kind: 'error', message: 'Email link is invalid or has expired' });
    expect(parseAuthHash('')).toBeUndefined();
    expect(parseAuthHash('#main')).toBeUndefined();
  });

  it('opening the link signs in on Profile', async () => {
    const { initAccount } = await import('@/data/account');
    initAccount();
    const router = createMemoryRouter(routes, { initialEntries: ['/profile'] });
    render(<RouterProvider router={router} />);
    expect(await screen.findByText(/Signed in as/, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(fake.state.setWith).toBe('AT');
  });
});
