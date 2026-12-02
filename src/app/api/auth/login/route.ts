import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { loginSchema } from '@/lib/validations';
import { genericError, logServerError, mutationGuard, rateLimit, rateLimitResponse } from '@/lib/security';

export async function POST(request: NextRequest) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const supabase = await createClient();
  try {
    const parsed = loginSchema.safeParse(await request.json());
    if (!parsed.success) return genericError('Email ou senha inválidos.');
    const limit = await rateLimit(supabase, request, 'auth-login', 10, 900, parsed.data.email);
      if (!limit.allowed) {
        return rateLimitResponse(limit) ?? genericError('Demasiadas tentativas. Tente novamente mais tarde.', 429);
    }
    const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
    if (error || !data.user) return genericError('Email ou senha inválidos.', 401);
    if (!data.user.email_confirmed_at && !data.user.confirmed_at) {
      await supabase.auth.signOut();
      return genericError('Confirme o seu email antes de iniciar sessão.', 403);
    }
    const { data: profile } = await supabase.from('profiles').select('status').eq('id', data.user.id).single();
    if (profile?.status === 'suspended') {
      await supabase.auth.signOut();
      return genericError('A sua conta está suspensa. Contacte o suporte.', 403);
    }
    return NextResponse.json({ redirectTo: '/dashboard' });
  } catch (error) {
    logServerError('auth_login_exception', error);
    return genericError();
  }
}