import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { genericError, logServerError, mutationGuard, rateLimit, rateLimitResponse } from '@/lib/security';

export async function POST(request: NextRequest) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const supabase = await createClient();
  const limit = await rateLimit(supabase, request, 'auth-google', 10, 900);
    if (!limit.allowed) {
      return rateLimitResponse(limit) ?? genericError('Demasiadas tentativas.', 429);
  }
  const body = await request.json().catch(() => ({})) as { next?: unknown };
  const next = typeof body.next === 'string' && body.next.startsWith('/') && !body.next.startsWith('//')
    ? body.next : '/dashboard';
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback?next=${encodeURIComponent(next)}`
    }
  });
  if (error || !data.url) {
    logServerError('auth_google', error);
    return genericError('Não foi possível iniciar sessão com Google.');
  }
  return NextResponse.json({ url: data.url });
}