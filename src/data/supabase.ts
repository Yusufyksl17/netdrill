import type { SupabaseClient } from '@supabase/supabase-js';
import type { SyncApi } from './sync';

/**
 * The Supabase client (spec §8.5). Only the public URL and publishable key are in the app; RLS
 * keeps each learner to their own rows. The library loads on demand: guests never download it.
 */

const URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '';
const KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';

export const supabaseConfigured = URL !== '' && KEY !== '';

/** Where the auth library keeps the session in localStorage. */
export const AUTH_STORAGE_KEY = 'netdrill.auth';

/** A saved session exists, so it is worth loading the library at start-up. */
export function hasStoredSession(): boolean {
  try {
    return localStorage.getItem(AUTH_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

let client: Promise<SupabaseClient> | undefined;

export function getClient(): Promise<SupabaseClient> {
  if (!supabaseConfigured) return Promise.reject(new Error('Sync is not set up'));
  client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(URL, KEY, {
      auth: {
        storageKey: AUTH_STORAGE_KEY,
        persistSession: true,
        autoRefreshToken: true,
        // Sign-in links return the session in the URL hash; authLink.ts reads it (D-P6-09).
        flowType: 'implicit',
        detectSessionInUrl: false,
      },
    }),
  );
  return client;
}

export function remoteApi(sb: SupabaseClient): SyncApi {
  return {
    async insertAttempts(rows) {
      const { error } = await sb
        .from('attempts')
        .upsert(rows, { onConflict: 'id', ignoreDuplicates: true });
      if (error) throw error;
    },
    async pullAttempts(afterCreated, afterId, limit) {
      const { data, error } = await sb.rpc('pull_attempts', {
        after_created: afterCreated,
        after_id: afterId,
        max_rows: limit,
      });
      if (error) throw error;
      return data as Awaited<ReturnType<SyncApi['pullAttempts']>>;
    },
    async getSettings() {
      const { data, error } = await sb
        .from('user_settings')
        .select('settings, updated_at')
        .maybeSingle();
      if (error) throw error;
      return data as Awaited<ReturnType<SyncApi['getSettings']>>;
    },
    async putSettings(settings, updatedAt) {
      const { data: auth } = await sb.auth.getSession();
      if (!auth.session) throw new Error('Not signed in');
      const { error } = await sb
        .from('user_settings')
        .upsert(
          { user_id: auth.session.user.id, settings, updated_at: updatedAt },
          { onConflict: 'user_id' },
        );
      if (error) throw error;
    },
  };
}
