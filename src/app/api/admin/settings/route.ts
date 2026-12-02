import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/supabase/server';
import { settingsSchema } from '@/lib/validations';
import { genericError, mutationGuard, clientIp } from '@/lib/security';

export async function PUT(request: NextRequest) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const { supabase, user, isAdmin } = await requireAdmin();
  if (!user || !isAdmin) return genericError('Acesso negado.', 403);
  const parsed = settingsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return genericError(parsed.error.issues[0]?.message ?? 'Configuração inválida.');
  const keyMap = {
    commissionPercent: 'commission_percent',
    holdDays: 'hold_days',
    minWithdrawal: 'min_withdrawal',
    maxWithdrawal: 'max_withdrawal',
    maxDailyWithdrawals: 'max_daily_withdrawals',
    metaVolume: 'meta_volume',
    adminWithdrawalAlert: 'admin_withdrawal_alert'
  } as const;
  const settings: Record<string, number> = {};
  for (const [clientKey, value] of Object.entries(parsed.data)) {
    settings[keyMap[clientKey as keyof typeof keyMap]] = value;
  }
  const { error } = await supabase.rpc('admin_update_settings', {
    p_settings: settings,
    p_ip: clientIp(request)
  });
  if (error) return genericError('Não foi possível guardar as configurações.');
  return NextResponse.json({ message: 'Configurações globais atualizadas.' });
}