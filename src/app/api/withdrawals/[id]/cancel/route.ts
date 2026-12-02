import { NextResponse, type NextRequest } from 'next/server';
import { requireUser } from '@/lib/supabase/server';
import { genericError, mutationGuard } from '@/lib/security';
import { sendWithdrawalStatusEmail } from '@/lib/email';

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const { supabase, user, profile } = await requireUser();
  if (!user || !profile) return genericError('Sessão inválida.', 401);
  const { data, error } = await supabase.rpc('cancel_withdrawal_request', { p_request_id: params.id });
  if (error || !data) return genericError('Só é possível cancelar um pedido pendente.', 409);
  if (profile.notification_withdrawals) {
    await sendWithdrawalStatusEmail({
      to: profile.email,
      status: 'cancelled',
      amount: data.amount,
      currency: data.currency
    });
  }
  return NextResponse.json({ message: 'Pedido cancelado e saldo devolvido.' });
}