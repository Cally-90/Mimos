import { requireUser } from '@/lib/supabase/server';
import { getBusinessSettings } from '@/lib/money';
import { WithdrawalManager, type WalletRow, type WithdrawalRow } from '@/components/dashboard/withdrawal-manager';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Saques' };

export default async function WithdrawalsPage() {
  const { supabase, user, profile } = await requireUser();
  if (!user || !profile) return null;
  const [walletResult, withdrawalResult, settings] = await Promise.all([
    supabase.rpc('get_wallet_summary'),
    supabase.from('withdrawal_requests').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
    getBusinessSettings(supabase)
  ]);
  return <WithdrawalManager
    wallets={(walletResult.data ?? []) as WalletRow[]}
    withdrawals={(withdrawalResult.data ?? []) as WithdrawalRow[]}
    payoutsEnabled={Boolean(profile.payouts_enabled && profile.stripe_account_id)}
    minWithdrawal={settings.minWithdrawal}
    maxWithdrawal={settings.maxWithdrawal}
  />;
}
