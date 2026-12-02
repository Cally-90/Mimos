import { requireAdmin } from '@/lib/supabase/server';
import { StatCard } from '@/components/dashboard/stat-card';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCurrency, formatDate } from '@/lib/utils';
import { CircleDollarSign, HandCoins, Users, Wallet } from 'lucide-react';
import Link from 'next/link';

export const metadata = { title: 'Admin · Visão geral' };

export default async function AdminOverviewPage() {
  const { supabase } = await requireAdmin();
  const [overviewResult, pendingResult, clientsResult] = await Promise.all([
    supabase.rpc('admin_overview').single(),
    supabase.from('withdrawal_requests').select('id, amount, currency, created_at, profiles!withdrawal_requests_user_id_fkey(email, store_name)').eq('status', 'pending').order('created_at').limit(5),
    supabase.from('profiles').select('id, email, full_name, store_name, created_at, status').eq('role', 'user').order('created_at', { ascending: false }).limit(5)
  ]);
  if (overviewResult.error) throw new Error(overviewResult.error.message);
  const overview = overviewResult.data as { total_volume: number; total_commissions: number; owed_to_clients: number; pending_withdrawals: number; new_clients: number };
  return <div className="space-y-6"><div><h1 className="text-2xl font-bold sm:text-3xl">Visão geral da plataforma</h1><p className="mt-1 text-sm text-muted-foreground">Volume, responsabilidades e operações que precisam de atenção.</p></div>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
      <StatCard title="Volume total" value={formatCurrency(Number(overview.total_volume))} icon={CircleDollarSign} />
      <StatCard title="Comissões" value={formatCurrency(Number(overview.total_commissions))} icon={HandCoins} />
      <StatCard title="Devido a clientes" value={formatCurrency(Number(overview.owed_to_clients))} icon={Wallet} />
      <StatCard title="Saques pendentes" value={formatCurrency(Number(overview.pending_withdrawals))} icon={Wallet} />
      <StatCard title="Novos clientes (30d)" value={String(overview.new_clients)} icon={Users} />
    </div>
    <div className="grid gap-6 lg:grid-cols-2">
      <Card><CardHeader><CardTitle>Saques a rever</CardTitle><CardDescription>Pedidos pendentes mais antigos.</CardDescription></CardHeader><CardContent>
        {(pendingResult.data ?? []).length === 0 ? <p className="py-6 text-sm text-muted-foreground">Não há saques pendentes.</p> : <ul className="space-y-3">{(pendingResult.data ?? []).map((item) => {
          const profile = item.profiles as unknown as { email: string; store_name: string | null } | null;
          return <li key={item.id} className="flex items-center justify-between gap-3 border-b pb-3 text-sm last:border-0"><div><p className="font-medium">{profile?.store_name || profile?.email}</p><p className="text-xs text-muted-foreground">{formatDate(item.created_at)}</p></div><span className="font-semibold">{formatCurrency(item.amount, item.currency)}</span></li>;
        })}</ul>}<Link href="/admin/withdrawals" className="mt-4 inline-block text-sm text-primary hover:underline">Abrir fila de saques</Link></CardContent></Card>
      <Card><CardHeader><CardTitle>Clientes recentes</CardTitle></CardHeader><CardContent><ul className="space-y-3">{(clientsResult.data ?? []).map((client) => <li key={client.id} className="flex items-center justify-between border-b pb-3 text-sm last:border-0"><div><Link href={`/admin/clients/${client.id}`} className="font-medium hover:text-primary">{client.store_name || client.full_name || client.email}</Link><p className="text-xs text-muted-foreground">{client.email}</p></div><span className="text-xs text-muted-foreground">{formatDate(client.created_at)}</span></li>)}</ul></CardContent></Card>
    </div>
  </div>;
}
