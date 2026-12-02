import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { forgotPasswordSchema } from '@/lib/validations';
import { genericError, logServerError, mutationGuard, rateLimit, rateLimitResponse } from '@/lib/security';

export async function POST(request: NextRequest) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const supabase = await createClient();
  try {
    const parsed = forgotPasswordSchema.safeParse(await request.json());
    if (!parsed.success) return genericError('Indique um email válido.');
    const limit = await rateLimit(supabase, request, 'auth-forgot', 5, 900, parsed.data.email);
      if (!limit.allowed) {
        return rateLimitResponse(limit) ?? genericError('Demasiadas tentativas. Tente novamente mais tarde.', 429);
    }
    const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
      redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/reset-password`
    });
    if (error) logServerError('auth_forgot', error);
    return NextResponse.json({
      message: 'Se existir uma conta com esse email, receberá instruções para redefinir a senha.'
    });
  } catch (error) {
    logServerError('auth_forgot_exception', error);
    return genericError();
  }
}