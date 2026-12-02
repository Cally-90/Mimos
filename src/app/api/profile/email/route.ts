import { NextResponse, type NextRequest } from 'next/server';
import { requireUser } from '@/lib/supabase/server';
import { emailSchema } from '@/lib/validations';
import { genericError, logServerError, mutationGuard, rateLimit, rateLimitResponse } from '@/lib/security';

export async function POST(request: NextRequest) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const { supabase, user } = await requireUser();
  if (!user) return genericError('Sessão inválida.', 401);
  const limit = await rateLimit(supabase, request, 'email-change', 3, 3600, user.id);
    if (!limit.allowed) {
      return rateLimitResponse(limit) ?? genericError('Demasiadas tentativas.', 429);
  }
  const body = await request.json().catch(() => null) as { email?: unknown } | null;
  const parsed = emailSchema.safeParse(body?.email);
  if (!parsed.success) return genericError('Indique um email válido.');
  const { error } = await supabase.auth.updateUser(
    { email: parsed.data },
    { emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/dashboard/settings` }
  );
  if (error) {
    logServerError('email_change', error);
    return genericError('Não foi possível iniciar a alteração de email.');
  }
  return NextResponse.json({ message: 'Enviámos uma confirmação para o novo email. A alteração só fica ativa após confirmar.' });
}