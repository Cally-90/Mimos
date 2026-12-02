import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { resetPasswordSchema } from '@/lib/validations';
import { genericError, logServerError, mutationGuard, rateLimit } from '@/lib/security';

export async function POST(request: NextRequest) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return genericError('A ligação expirou. Peça uma nova recuperação de senha.', 401);
  if (!await rateLimit(supabase, request, 'auth-reset', 5, 900, user.id)) {
    return genericError('Demasiadas tentativas.', 429);
  }
  const parsed = resetPasswordSchema.safeParse(await request.json());
  if (!parsed.success) return genericError(parsed.error.issues[0]?.message ?? 'Senha inválida.');
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    logServerError('auth_reset', error);
    return genericError('Não foi possível redefinir a senha.');
  }
  return NextResponse.json({ message: 'Senha alterada com sucesso.', redirectTo: '/dashboard' });
}