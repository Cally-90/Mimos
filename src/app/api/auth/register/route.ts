import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { registerSchema } from '@/lib/validations';
import { genericError, logServerError, mutationGuard, rateLimit, rateLimitResponse } from '@/lib/security';

export async function POST(request: NextRequest) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const supabase = await createClient();
  const limit = await rateLimit(supabase, request, 'auth-register', 5, 900);
    if (!limit.allowed) {
      return rateLimitResponse(limit) ?? genericError('Demasiadas tentativas. Tente novamente mais tarde.', 429);
  }
  try {
    const parsed = registerSchema.safeParse(await request.json());
    if (!parsed.success) return genericError(parsed.error.issues[0]?.message ?? 'Dados inválidos.');
    const { email, password, fullName } = parsed.data;
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/dashboard`
      }
    });
    if (error) {
      logServerError('auth_register', error);
      return genericError('Não foi possível criar a conta. Verifique os dados ou tente iniciar sessão.');
    }
    return NextResponse.json({
      message: 'Conta criada. Enviámos um email de confirmação; confirme o endereço antes de entrar.'
    });
  } catch (error) {
    logServerError('auth_register_exception', error);
    return genericError();
  }
}