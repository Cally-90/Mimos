import { NextResponse, type NextRequest } from 'next/server';
import { requireUser } from '@/lib/supabase/server';
import { withdrawalSchema } from '@/lib/validations';
import { getBusinessSettings } from '@/lib/money';
import { genericError, logServerError, mutationGuard, rateLimit, rateLimitResponse } from '@/lib/security';
import { sendAdminWithdrawalAlert, sendWithdrawalStatusEmail } from '@/lib/email';

const errorMessages: Record<string, string> = {
  below_minimum: 'O valor está abaixo do mínimo permitido.',
  above_maximum: 'O valor excede o máximo por pedido.',
  insufficient_balance: 'Saldo disponível insuficiente.',
  pending_withdrawal_exists: 'Já tem um pedido de saque pendente.',
  daily_limit_reached: 'Atingiu o limite diário de pedidos de saque.',
  payouts_not_enabled: 'A sua conta Stripe ainda não tem levantamentos ativos.',
  account_unavailable: 'A sua conta não está disponível para saques.'
};

export async function POST(request: NextRequest) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const { supabase, user, profile } = await requireUser();
  if (!user || !profile) return genericError('Sessão inválida.', 401);
  const limit = await rateLimit(supabase, request, 'withdrawal-create', 10, 3600, user.id);
    if (!limit.allowed) {
      return rateLimitResponse(limit) ?? genericError('Demasiados pedidos. Tente mais tarde.', 429);
  }
  const parsed = withdrawalSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return genericError('Dados de saque inválidos.');

  try {
    const settings = await getBusinessSettings(supabase);
    const { data, error } = await supabase.rpc('create_withdrawal_request', {
      p_amount: parsed.data.amount,
      p_currency: parsed.data.currency,
      p_min: settings.minWithdrawal,
      p_max: settings.maxWithdrawal,
      p_daily_limit: settings.maxDailyWithdrawals
    });
    if (error || !data) {
      const key = error?.message ?? '';
      return genericError(errorMessages[key] ?? 'Não foi possível criar o pedido de saque.', 409);
    }
    if (profile.email && profile.notification_withdrawals) {
      await sendWithdrawalStatusEmail({
        to: profile.email,
        status: 'pending',
        amount: parsed.data.amount,
        currency: parsed.data.currency
      });
    }
    if (parsed.data.amount >= settings.adminWithdrawalAlert) {
      await sendAdminWithdrawalAlert({
        amount: parsed.data.amount,
        currency: parsed.data.currency,
        withdrawalId: data.id,
        customerEmail: profile.email
      });
    }
    return NextResponse.json({ id: data.id, message: 'Pedido de saque criado.' }, { status: 201 });
  } catch (error) {
    logServerError('withdrawal_create', error);
    return genericError('Não foi possível criar o pedido de saque.');
  }
}