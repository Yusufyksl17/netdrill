/**
 * Sign-in links (D-P6-09). Supabase's default email has a link instead of a code; it comes back
 * to the site with the session (or an error) in the URL hash. This module runs before the router
 * is created: it takes the hash out of the address bar and opens Profile, where the sign-in
 * finishes. Nothing here loads the Supabase library.
 */

export type AuthLink =
  | { kind: 'session'; accessToken: string; refreshToken: string }
  | { kind: 'error'; message: string };

export function parseAuthHash(hash: string): AuthLink | undefined {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (accessToken && refreshToken) return { kind: 'session', accessToken, refreshToken };
  const error = params.get('error_description') ?? params.get('error');
  if (error) return { kind: 'error', message: error.replace(/\+/g, ' ') };
  return undefined;
}

function take(): AuthLink | undefined {
  if (typeof window === 'undefined') return undefined;
  const link = parseAuthHash(window.location.hash);
  if (link) window.history.replaceState(null, '', '/profile');
  return link;
}

/** The sign-in link this page was opened with, if any. */
export const pendingAuthLink: AuthLink | undefined = take();
