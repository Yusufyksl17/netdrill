import { describe, expect, it } from 'vitest';
import { friendly } from '@/data/account';

describe('sign-in error messages', () => {
  it('explains the hourly email limit instead of asking to wait minutes', () => {
    const msg = friendly({ status: 429, message: 'email rate limit exceeded' });
    expect(msg).toContain('about an hour');
    expect(msg).toContain('progress is safe');
  });

  it('explains an expired or reused sign-in link', () => {
    expect(friendly(new Error('Email link is invalid or has expired'))).toContain(
      'link has expired',
    );
  });

  it('says the server could not be reached on network errors', () => {
    expect(friendly(new TypeError('Failed to fetch'))).toContain('could not be reached');
  });
});
