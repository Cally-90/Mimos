import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { requireAdmin } from '@/lib/supabase/server';
import { getBusinessSettings } from '@/lib/money';
import { PaymentProgress } from '@/components/payment-progress';
import { ClientStatusButton } from '@/components/admin/client-status-button';
import { SaleStatusBadge } from '@/components/dashboard/sales-table';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCurrency, formatDate } from '@/lib/utils';

export const metadata = { title: 'Admin · Cliente' };

export default async function ClientDetailPage({ params }: { params: { id: string } }) {
  const { supabase } = await requireAdmin();
  const { data: client } = await supabase.from('profiles').select('*').eq('id', params.id).eq('role', 'user').single();
  if (!client) notFound();
  const [volumeResult, ledgerResult, productsResult, salesResult, withdrawalsResult, settings] = await Promise.all([
    supabase.from('client_volume').select('currency, volume').eq('user_id', client.id),
    supabase.from('ledger').select('amount, currency, available_at, type, created_at').eq('user_id', client.id).order('created_at', { ascending: false }),
    supabase.from('products').select('id, name, amount, currency, active, created_at').eq('owner_id', client.id).order('created_at', { ascending: false }),
    supabase.from('sales').select('id, amount, currency, status, customer_email, created_at').eq('owner_id', client.id).order('created_at', { ascending: false }).limit(10),
    supabase.from('withdrawal_requests').select('*').eq('user_id', client.id).order('created_at', { ascending: false }).limit(10),
    getBusinessSettings(supabase)
  ]);
  const volume = volumeResult.data?.find((row) => row.currency === 'eur') ?? volumeResult.data?.[0];
  const currency = volume?.currency ?? 'eur';
  const now = Date.now();
  const balances = new Map<string, { available: number; held: number }>();
  for (const row of ledgerResult.data ?? []) {
    const current = balances.get(row.currency) ?? { available: 0, held: 0 };
    if (new Date(row.available_at).getTime() <= now) current.available += row.amount;
    else if (row.type === 'sale_credit') current.held += row.amount;
    balances.set(row.currency, current);
  }
  return <div className="space-y-6"><Link href="/admin/clients" className="inline-flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4" />Clientes</Link>
    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><h1 className="text-2xl font-bold">{client.store_name || client.full_name || client.email}</h1><p className="text-sm text-muted-foreground">{client.email} · cliente desde {formatDate(client.created_at)}</p></div>
      <div className="flex items-center gap-2"><Badge variant={client.status === 'active' ? 'success' : 'destructive'}>{client.status}</Badge><ClientStatusButton userId={client.id} status={client.status} /></div></div>
    <div className="grid gap-4 sm:grid-cols-3"><Info title="Stripe" value={client.stripe_status} /><Info title="Cobranças" value={client.charges_enabled ? 'Ativas' : 'Inativas'} /><Info title="Levantamentos" value={client.payouts_enabled ? 'Ativos' : 'Inativos'} /></div>
    <PaymentProgress volume={Number(volume?.volume ?? 0)} currency={currency} metaVolume={settings.metaVolume} />
    <div className="grid gap-4 md:grid-cols-2">{[...balances.entries()].map(([code, balance]) => <Card key={code}><CardHeader><CardTitle>Saldo {code.toUpperCase()}</CardTitle></CardHeader><CardContent><p className="text-xl font-bold">{formatCurrency(balance.available, code)}</p><p className="text-sm text-muted-foreground">{formatCurrency(balance.held, code)} em retenção</p></CardContent></Card>)}</div>
    <div className="grid gap-6 xl:grid-cols-2">
      <Card><CardHeader><CardTitle>Produtos</CardTitle><CardDescription>{productsResult.data?.length ?? 0} produto(s)</CardDescription></CardHeader><CardContent>{(productsResult.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">Sem produtos.</p> : <ul className="space-y-3">{(productsResult.data ?? []).map((product) => <li key={product.id} className="flex justify-between border-b pb-2 text-sm last:border-0"><span>{product.name}<Badge className="ml-2" variant={product.active ? 'success' : 'secondary'}>{product.active ? 'ativo' : 'inativo'}</Badge></span><span className="font-medium">{formatCurrency(product.amount, product.currency)}</span></li>)}</ul>}</CardContent></Card>
      <Card><CardHeader><CardTitle>Últimas vendas</CardTitle></CardHeader><CardContent>{(salesResult.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">Sem vendas.</p> : <ul className="space-y-3">{(salesResult.data ?? []).map((sale) => <li key={sale.id} className="flex items-center justify-between border-b pb-2 text-sm last:border-0"><div><p>{sale.customer_email ?? 'Cliente'}</p><p className="text-xs text-muted-foreground">{formatDate(sale.created_at)}</p></div><div className="text-right"><p className="font-medium">{formatCurrency(sale.amount, sale.currency)}</p><SaleStatusBadge status={sale.status} /></div></li>)}</ul>}</CardContent></Card>
    </div>
    <Card><CardHeader><CardTitle>Saques</CardTitle></CardHeader><CardContent>{(withdrawalsResult.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">Sem pedidos de saque.</p> : <ul className="space-y-3">{(withdrawalsResult.data ?? []).map((withdrawal) => <li key={withdrawal.id} className="flex justify-between border-b pb-2 text-sm last:border-0"><span>{formatDate(withdrawal.created_at)} · {withdrawal.status}</span><span className="font-medium">{formatCurrency(withdrawal.amount, withdrawal.currency)}</span></li>)}</ul>}</CardContent></Card>
  </div>;
}

function Info({ title, value }: { title: string; value: string }) {
  return <Card><CardContent className="p-5"><p className="text-xs uppercase text-muted-foreground">{title}</p><p className="mt-1 font-semibold capitalize">{value}</p></CardContent></Card>;
}
