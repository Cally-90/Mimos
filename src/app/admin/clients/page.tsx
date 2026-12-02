import Link from 'next/link';
import { requireAdmin } from '@/lib/supabase/server';
import { getBusinessSettings } from '@/lib/money';
import { Badge, Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ClientStatusButton } from '@/components/admin/client-status-button';
import { formatCurrency, formatDate } from '@/lib/utils';

export const metadata = { title: 'Admin · Clientes' };
type Search = { q?: string };

export default async function AdminClientsPage({ searchParams }: { searchParams: Search }) {
  const { supabase } = await requireAdmin();
  const queryText = (searchParams.q ?? '').trim().slice(0, 100);
  let query = supabase.from('profiles').select('id, email, full_name, store_name, status, stripe_status, created_at').eq('role', 'user').order('created_at', { ascending: false }).limit(200);
  if (queryText) {
    const safe = queryText.replace(/[%,*()]/g, '');
    query = query.or(`email.ilike.%${safe}%,full_name.ilike.%${safe}%,store_name.ilike.%${safe}%`);
  }
  const { data: clients, error } = await query;
  if (error) throw new Error(error.message);
  const ids = (clients ?? []).map((client) => client.id);
  const [volumes, ledger, settings] = await Promise.all([
    ids.length ? supabase.from('client_volume').select('user_id, currency, volume').in('user_id', ids) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from('ledger').select('user_id, amount, currency, available_at, type').in('user_id', ids) : Promise.resolve({ data: [] }),
    getBusinessSettings(supabase)
  ]);
  const volumeMap = new Map<string, number>();
  for (const row of volumes.data ?? []) volumeMap.set(`${row.user_id}:${row.currency}`, Number(row.volume));
  const balanceMap = new Map<string, number>();
  const now = Date.now();
  for (const row of ledger.data ?? []) {
    if (new Date(row.available_at).getTime() <= now) {
      const key = `${row.user_id}:${row.currency}`;
      balanceMap.set(key, (balanceMap.get(key) ?? 0) + row.amount);
    }
  }

  return <div className="space-y-5"><div><h1 className="text-2xl font-bold sm:text-3xl">Clientes</h1><p className="mt-1 text-sm text-muted-foreground">Pesquise, acompanhe volume e gira o acesso.</p></div>
    <form className="flex max-w-md gap-2"><Input name="q" defaultValue={queryText} placeholder="Nome, email ou loja" aria-label="Pesquisar clientes" /><button className="rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">Pesquisar</button></form>
    <Card><CardContent className="p-0"><div className="overflow-x-auto"><table className="w-full min-w-[1000px] text-sm"><thead><tr className="border-b text-left text-muted-foreground"><th className="p-4">Cliente</th><th className="p-4">Estado</th><th className="p-4">Stripe</th><th className="p-4">Volume</th><th className="p-4">Saldo</th><th className="p-4">Progresso $0–$10k</th><th className="p-4 text-right">Ações</th></tr></thead>
      <tbody>{(clients ?? []).length === 0 ? <tr><td colSpan={7} className="p-10 text-center text-muted-foreground">Nenhum cliente encontrado.</td></tr> : (clients ?? []).map((client) => {
        const volume = volumeMap.get(`${client.id}:eur`) ?? [...volumeMap.entries()].find(([key]) => key.startsWith(client.id))?.[1] ?? 0;
        const balanceEntry = [...balanceMap.entries()].find(([key]) => key.startsWith(client.id));
        const balance = balanceEntry?.[1] ?? 0;
        const currency = balanceEntry?.[0].split(':')[1] ?? 'eur';
        const percent = Math.min(100, (volume / settings.metaVolume) * 100);
        return <tr key={client.id} className="border-b last:border-0"><td className="p-4"><Link href={`/admin/clients/${client.id}`} className="font-medium hover:text-primary">{client.store_name || client.full_name || 'Sem nome'}</Link><p className="text-xs text-muted-foreground">{client.email}</p><p className="text-xs text-muted-foreground">Desde {formatDate(client.created_at)}</p></td>
          <td className="p-4"><Badge variant={client.status === 'active' ? 'success' : 'destructive'}>{client.status}</Badge></td>
          <td className="p-4"><Badge variant={client.stripe_status === 'active' ? 'success' : client.stripe_status === 'restricted' ? 'warning' : 'secondary'}>{client.stripe_status}</Badge></td>
          <td className="p-4 font-medium">{formatCurrency(volume)}</td><td className="p-4">{formatCurrency(balance, currency)}</td>
          <td className="p-4"><div className="flex items-center gap-2"><div className="h-2 w-28 overflow-hidden rounded-full bg-secondary"><div className="h-full bg-primary" style={{ width: `${percent}%` }} /></div><span className="text-xs">{percent.toFixed(0)}%</span></div></td>
          <td className="p-4 text-right"><ClientStatusButton userId={client.id} status={client.status} /></td></tr>;
      })}</tbody></table></div></CardContent></Card>
  </div>;
}
