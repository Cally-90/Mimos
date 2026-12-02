import { requireAdmin } from '@/lib/supabase/server';
import { WithdrawalReview, type AdminWithdrawal } from '@/components/admin/withdrawal-review';

export const metadata = { title: 'Admin · Saques' };

export default async function AdminWithdrawalsPage({ searchParams }: { searchParams: { status?: string } }) {
  const { supabase } = await requireAdmin();
  const status = ['pending', 'paid', 'rejected', 'failed', 'cancelled'].includes(searchParams.status ?? '') ? searchParams.status : undefined;
  let query = supabase.from('withdrawal_requests')
    .select('id, amount, currency, status, reason, stripe_transfer_id, created_at, reviewed_at, customer:profiles!withdrawal_requests_user_id_fkey(email, full_name, store_name, stripe_account_id, payouts_enabled, status)')
    .order('created_at', { ascending: false }).limit(200);
  if (status) query = query.eq('status', status);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const withdrawals = (data ?? []).map((row) => ({ ...row, customer: row.customer as unknown as AdminWithdrawal['customer'] }));
  return <div className="space-y-4"><div className="flex gap-2 text-xs">{['pending', 'paid', 'rejected', 'cancelled'].map((item) => <a key={item} href={`/admin/withdrawals?status=${item}`} className="rounded-md border bg-background px-3 py-1.5 hover:bg-accent">{item}</a>)}<a href="/admin/withdrawals" className="rounded-md border bg-background px-3 py-1.5">Todos</a></div>
    <WithdrawalReview withdrawals={withdrawals} /></div>;
}
