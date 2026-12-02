import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/supabase/server';
import { withdrawalReviewSchema } from '@/lib/validations';
import { createConnectedTransfer } from '@/lib/stripe/payment-links';
import { clientIp, genericError, logServerError, mutationGuard, rateLimit, rateLimitResponse } from '@/lib/security';
import { sendWithdrawalStatusEmail } from '@/lib/email';

export async function POST(request: NextRequest) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const { supabase, user, isAdmin } = await requireAdmin();
  if (!user || !isAdmin) return genericError('Acesso negado.', 403);
  const limit = await rateLimit(supabase, request, 'admin-withdrawal-review', 60, 3600, user.id);
    if (!limit.allowed) {
      return rateLimitResponse(limit) ?? genericError('Demasiadas operações.', 429);
  }
  const parsed = withdrawalReviewSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return genericError(parsed.error.issues[0]?.message ?? 'Dados inválidos.');

  const { data: withdrawal } = await supabase
    .from('withdrawal_requests').select('*').eq('id', parsed.data.id).single();
  if (!withdrawal) return genericError('Pedido não encontrado.', 404);
  if (parsed.data.action === 'reject' && withdrawal.status !== 'pending') {
    return genericError('Só é possível rejeitar um pedido pendente.', 409);
  }
  if (parsed.data.action === 'approve' && !['pending', 'approved'].includes(withdrawal.status)) {
    return genericError('Este pedido já foi processado.', 409);
  }

  const { data: customer } = await supabase
    .from('profiles').select('email, stripe_account_id, payouts_enabled, notification_withdrawals, status')
    .eq('id', withdrawal.user_id).single();
  if (!customer) return genericError('Cliente não encontrado.', 404);

  try {
    if (parsed.data.action === 'reject') {
      const { data, error } = await supabase.rpc('reject_withdrawal', {
        p_request_id: withdrawal.id,
        p_reason: parsed.data.reason,
        p_ip: clientIp(request)
      });
      if (error || !data) throw new Error(error?.message ?? 'reject_failed');
      if (customer.notification_withdrawals) {
        await sendWithdrawalStatusEmail({
          to: customer.email, status: 'rejected', amount: withdrawal.amount,
          currency: withdrawal.currency, reason: parsed.data.reason
        });
      }
      return NextResponse.json({ message: 'Saque rejeitado e saldo devolvido.' });
    }

    // Um pedido já aprovado pode ser concluído mesmo que o estado da conta tenha
    // mudado depois da transferência; novas aprovações exigem conta ativa.
    if (!customer.stripe_account_id) {
      return genericError('O cliente não tem conta Stripe ligada.', 409);
    }
    if (withdrawal.status === 'pending') {
      if (customer.status !== 'active') return genericError('O cliente está suspenso.', 409);
      if (!customer.payouts_enabled) {
        return genericError('A conta Stripe do cliente não tem levantamentos ativos.', 409);
      }
    }

    const { error: beginError } = await supabase.rpc('begin_withdrawal_approval', {
      p_request_id: withdrawal.id,
      p_ip: clientIp(request)
    });
    if (beginError) throw new Error(`begin_approval:${beginError.message}`);

    if (withdrawal.status === 'pending' && customer.notification_withdrawals) {
      await sendWithdrawalStatusEmail({
        to: customer.email, status: 'approved', amount: withdrawal.amount, currency: withdrawal.currency
      });
    }

    const transfer = await createConnectedTransfer({
      amount: withdrawal.amount,
      currency: withdrawal.currency,
      destination: customer.stripe_account_id,
      withdrawalId: withdrawal.id
    });
    const { data, error } = await supabase.rpc('complete_withdrawal_paid', {
      p_request_id: withdrawal.id,
      p_transfer_id: transfer.id,
      p_ip: clientIp(request)
    });
    if (error || !data) throw new Error(error?.message ?? 'complete_failed');

    if (customer.notification_withdrawals) {
      await sendWithdrawalStatusEmail({
        to: customer.email, status: 'paid', amount: withdrawal.amount, currency: withdrawal.currency
      });
    }
    return NextResponse.json({ message: 'Saque aprovado e transferência criada.', transferId: transfer.id });
  } catch (error) {
    logServerError('admin_withdrawal_review', error);
    return genericError('Não foi possível processar o saque. Uma nova tentativa usa a mesma chave idempotente.');
  }
}