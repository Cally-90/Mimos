import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getBusinessDefaults } from '@/lib/env';

export const businessSettingsSchema = z.object({
  commissionPercent: z.number().min(0).max(100),
  holdDays: z.number().int().min(0).max(365),
  minWithdrawal: z.number().int().min(1),
  maxWithdrawal: z.number().int().min(1),
  maxDailyWithdrawals: z.number().int().min(1).max(100),
  metaVolume: z.number().int().min(1),
  adminWithdrawalAlert: z.number().int().min(0)
});

export type BusinessSettings = z.infer<typeof businessSettingsSchema>;

const keyMap = {
  commission_percent: 'commissionPercent',
  hold_days: 'holdDays',
  min_withdrawal: 'minWithdrawal',
  max_withdrawal: 'maxWithdrawal',
  max_daily_withdrawals: 'maxDailyWithdrawals',
  meta_volume: 'metaVolume',
  admin_withdrawal_alert: 'adminWithdrawalAlert'
} as const;

export async function getBusinessSettings(supabase: SupabaseClient): Promise<BusinessSettings> {
  const defaults = getBusinessDefaults();
  const { data, error } = await supabase.from('platform_settings').select('key, value');
  if (error || !data) return defaults;
  const merged: Record<string, number> = { ...defaults };
  for (const row of data) {
    const target = keyMap[row.key as keyof typeof keyMap];
    const parsed = z.coerce.number().safeParse(row.value);
    if (target && parsed.success) merged[target] = parsed.data;
  }
  const result = businessSettingsSchema.safeParse(merged);
  if (!result.success || result.data.maxWithdrawal < result.data.minWithdrawal) return defaults;
  return result.data;
}

export function calculatePlatformFee(grossAmount: number, commissionPercent: number): number {
  if (!Number.isSafeInteger(grossAmount) || grossAmount < 0) throw new Error('invalid_gross_amount');
  if (!Number.isFinite(commissionPercent) || commissionPercent < 0 || commissionPercent > 100) {
    throw new Error('invalid_commission');
  }
  const fee = Math.round((grossAmount * commissionPercent) / 100);
  return Math.min(grossAmount, fee);
}

export function calculateRefundNet(refundDelta: number, grossAmount: number, originalFee: number): number {
  if (refundDelta <= 0 || grossAmount <= 0) return 0;
  const proportionalFee = Math.round((refundDelta * originalFee) / grossAmount);
  return refundDelta - proportionalFee;
}

export function addDays(date: Date, days: number): string {
  return new Date(date.getTime() + days * 86_400_000).toISOString();
}