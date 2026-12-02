import { cookies } from 'next/headers';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { getPublicEnv, requireServiceRoleKey } from '@/lib/env';
import { authCookieOptions } from '@/lib/supabase/cookies';

export async function createClient() {
  const cookieStore = cookies();
  const { supabaseUrl, supabaseAnonKey } = getPublicEnv();

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookieOptions: authCookieOptions,
    cookies: {
      get(name: string) {
        return cookieStore.get(name)?.value;
      },
      set(name: string, value: string, options: CookieOptions) {
        try {
          cookieStore.set({ name, value, ...options });
        } catch {
          // Server Components cannot write cookies; middleware refreshes the session.
        }
      },
      remove(name: string, options: CookieOptions) {
        try {
          cookieStore.set({ name, value: '', ...options });
        } catch {
          // See above.
        }
      }
    }
  });
}

/** Operações privilegiadas sem escrita direta do browser (webhook e ligação Connect verificada). */
export function createServiceClient() {
  const { supabaseUrl } = getPublicEnv();
  return createSupabaseClient(supabaseUrl, requireServiceRoleKey(), {
    auth: { autoRefreshToken: false, persistSession: false }
  });
}

export async function requireUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { supabase, user: null, profile: null };
  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', data.user.id)
    .single();
  return { supabase, user: data.user, profile };
}

export async function requireAdmin() {
  const context = await requireUser();
  if (!context.user || !context.profile || context.profile.role !== 'admin' || context.profile.status !== 'active') {
    return { ...context, isAdmin: false };
  }
  return { ...context, isAdmin: true };
}
