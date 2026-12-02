import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { changePasswordSchema } from '@/lib/validations';
import { genericError, logServerError, mutationGuard, rateLimit, rateLimitResponse } from '@/lib/security';

export async function POST(request: NextRequest) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return genericError('Sessão inválida.', 401);
  const limit = await rateLimit(supabase, request, 'auth-change-password', 5, 900, user.id);
    if (!limit.allowed) {
      return rateLimitResponse(limit) ?? genericError('Demasiadas tentativas.', 429);
  }
  const parsed = changePasswordSchema.safeParse(await request.json());
  if (!parsed.success) return genericError(parsed.error.issues[0]?.message ?? 'Dados inválidos.');
  const { error: reauthError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: parsed.data.currentPassword
  });
  if (reauthError) return genericError('A senha atual está incorreta.', 403);
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    logServerError('auth_change_password', error);
    return genericError('Não foi possível alterar a senha.');
  }
  return NextResponse.json({ message: 'Senha alterada com sucesso.' });
}