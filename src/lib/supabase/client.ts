'use client';

import { createBrowserClient } from '@supabase/ssr';

let tokenPromise: Promise<string | null> | null = null;

async function fetchRealtimeToken(): Promise<string | null> {
  tokenPromise ??= fetch('/api/auth/token', { cache: 'no-store', credentials: 'same-origin' })
    .then(async (response) => {
      if (!response.ok) return null;
      const payload = await response.json() as { token?: string | null };
      return payload.token ?? null;
    })
    .catch(() => null)
    .finally(() => { tokenPromise = null; });
  return tokenPromise;
}

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Configuração do Supabase em falta.');
  return createBrowserClient(url, key, {
    // A sessão vive apenas em cookies httpOnly; o Realtime usa um token em memória.
    accessToken: fetchRealtimeToken
  });
}
