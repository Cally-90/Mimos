import { NextResponse, type NextRequest } from 'next/server';
import { requireUser } from '@/lib/supabase/server';
import { profileSchema } from '@/lib/validations';
import { genericError, logServerError, mutationGuard } from '@/lib/security';

export async function PATCH(request: NextRequest) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const { supabase, user } = await requireUser();
  if (!user) return genericError('Sessão inválida.', 401);
  const parsed = profileSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return genericError(parsed.error.issues[0]?.message ?? 'Dados inválidos.');
  const { error } = await supabase.from('profiles').update({
    full_name: parsed.data.fullName,
    phone: parsed.data.phone || null,
    country: parsed.data.country,
    store_name: parsed.data.storeName || null,
    notification_sales: parsed.data.notificationSales,
    notification_withdrawals: parsed.data.notificationWithdrawals
  }).eq('id', user.id);
  if (error) {
    logServerError('profile_update', error);
    return genericError('Não foi possível atualizar o perfil.');
  }
  return NextResponse.json({ message: 'Perfil atualizado.' });
}
