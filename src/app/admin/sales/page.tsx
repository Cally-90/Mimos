import { requireAdmin } from '@/lib/supabase/server';
import { SaleStatusBadge } from '@/components/dashboard/sales-table';
import { Card, CardContent } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { formatCurrency, formatDate } from '@/lib/utils';

export const metadata = { title: 'Admin · Vendas' };
type Search = { q?: string; status?: string; from?: string; to?: string; page?: string };

export default async function AdminSalesPage({ searchParams }: { searchParams: Search }) {
  const { supabase } = await requireAdmin();
  const page = Math.max(1, Number(searchParams.page) || 1);
  const pageSize = 50;
  let query = supabase.from('sales')
    .select('id, amount, platform_fee, amount_refunded, currency, status, customer_email, created_at, product:products(name), owner:profiles!sales_owner_id_fkey(email, store_name)', { count: 'exact' })
    .order('created_at', { ascending: false });
  if (searchParams.status) query = query.eq('status', searchParams.status);
  if (searchParams.from) query = query.gte('created_at', new Date(`${searchParams.from}T00:00:00`).toISOString());
  if (searchParams.to) query = query.lte('created_at', new Date(`${searchParams.to}T23:59:59`).toISOString());
  if (searchParams.q) query = query.ilike('customer_email', `%${searchParams.q.replace(/[%,*()]/g, '')}%`);
  const { data: sales, count, error } = await query.range((page - 1) * pageSize, page * pageSize - 1);
  if (error) throw new Error(error.message);
  const pages = Math.max(1, Math.ceil((count ?? 0) / pageSize));
  const exportParams = new URLSearchParams(Object.entries(searchParams).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
  const previousParams = new URLSearchParams(exportParams); previousParams.set('page', String(page - 1));
  const nextParams = new URLSearchParams(exportParams); nextParams.set('page', String(page + 1));
  return <div className="space-y-5"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><h1 className="text-2xl font-bold sm:text-3xl">Todas as vendas</h1><p className="text-sm text-muted-foreground">{count ?? 0} resultado(s).</p></div>
    <a href={`/api/admin/sales/export?${exportParams}`} className="rounded-md border bg-background px-4 py-2 text-sm font-medium">Exportar CSV</a></div>
    <form className="flex flex-wrap items-end gap-2"><Input name="q" defaultValue={searchParams.q} placeholder="Email do cliente" className="max-w-56" /><Select name="status" defaultValue={searchParams.status ?? ''} className="max-w-44"><option value="">Todos os estados</option>{['paid', 'pending', 'expired', 'failed', 'partially_refunded', 'refunded'].map((status) => <option key={status} value={status}>{status}</option>)}</Select>
      <Input type="date" name="from" defaultValue={searchParams.from} className="max-w-40" /><Input type="date" name="to" defaultValue={searchParams.to} className="max-w-40" /><button className="h-10 rounded-md bg-primary px-4 text-sm text-primary-foreground">Filtrar</button></form>
    <Card><CardContent className="p-0"><div className="overflow-x-auto"><table className="w-full min-w-[1050px] text-sm"><thead><tr className="border-b text-left text-muted-foreground"><th className="p-4">Data</th><th className="p-4">Produto</th><th className="p-4">Vendedor</th><th className="p-4">Cliente</th><th className="p-4">Estado</th><th className="p-4 text-right">Bruto</th><th className="p-4 text-right">Comissão</th></tr></thead>
      <tbody>{(sales ?? []).length === 0 ? <tr><td colSpan={7} className="p-10 text-center text-muted-foreground">Nenhuma venda encontrada.</td></tr> : (sales ?? []).map((sale) => {
        const product = sale.product as unknown as { name: string } | null;
        const owner = sale.owner as unknown as { email: string; store_name: string | null } | null;
        return <tr key={sale.id} className="border-b last:border-0"><td className="p-4">{formatDate(sale.created_at)}</td><td className="p-4">{product?.name}</td><td className="p-4"><p>{owner?.store_name || '—'}</p><p className="text-xs text-muted-foreground">{owner?.email}</p></td><td className="p-4 text-muted-foreground">{sale.customer_email ?? '—'}</td><td className="p-4"><SaleStatusBadge status={sale.status} /></td><td className="p-4 text-right font-medium">{formatCurrency(sale.amount, sale.currency)}</td><td className="p-4 text-right">{formatCurrency(sale.platform_fee, sale.currency)}</td></tr>;
      })}</tbody></table></div></CardContent></Card>
    <div className="flex items-center justify-between text-sm"><span>Página {page} de {pages}</span><div className="flex gap-2">{page > 1 ? <a className="rounded border bg-background px-3 py-1.5" href={`?${previousParams}`}>Anterior</a> : null}{page < pages ? <a className="rounded border bg-background px-3 py-1.5" href={`?${nextParams}`}>Seguinte</a> : null}</div></div>
  </div>;
}
