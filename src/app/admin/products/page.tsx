import { requireAdmin } from '@/lib/supabase/server';
import { Badge, Card, CardContent } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { formatCurrency, formatDate } from '@/lib/utils';

export const metadata = { title: 'Admin · Produtos' };

export default async function AdminProductsPage({ searchParams }: { searchParams: { q?: string; status?: string } }) {
  const { supabase } = await requireAdmin();
  const q = (searchParams.q ?? '').replace(/[%,*()]/g, '').slice(0, 100);
  let query = supabase.from('products')
    .select('id, name, amount, currency, active, payment_link_url, created_at, owner:profiles!products_owner_id_fkey(email, store_name)')
    .order('created_at', { ascending: false }).limit(300);
  if (q) query = query.ilike('name', `%${q}%`);
  if (searchParams.status === 'active') query = query.eq('active', true);
  if (searchParams.status === 'inactive') query = query.eq('active', false);
  const { data: products, error } = await query;
  if (error) throw new Error(error.message);
  return <div className="space-y-5"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><h1 className="text-2xl font-bold sm:text-3xl">Todos os produtos</h1><p className="text-sm text-muted-foreground">Visão global de produtos e links.</p></div>
    <a href={`/api/admin/products/export?q=${encodeURIComponent(q)}&status=${searchParams.status ?? ''}`} className="rounded-md border bg-background px-4 py-2 text-sm font-medium">Exportar CSV</a></div>
    <form className="flex flex-wrap gap-2"><Input name="q" defaultValue={q} placeholder="Pesquisar produto" className="max-w-xs" /><Select name="status" defaultValue={searchParams.status ?? ''} className="max-w-40"><option value="">Todos</option><option value="active">Ativos</option><option value="inactive">Inativos</option></Select><button className="rounded-md bg-primary px-4 text-sm text-primary-foreground">Filtrar</button></form>
    <Card><CardContent className="p-0"><div className="overflow-x-auto"><table className="w-full min-w-[900px] text-sm"><thead><tr className="border-b text-left text-muted-foreground"><th className="p-4">Produto</th><th className="p-4">Vendedor</th><th className="p-4">Preço</th><th className="p-4">Estado</th><th className="p-4">Criado</th><th className="p-4">Link</th></tr></thead>
      <tbody>{(products ?? []).length === 0 ? <tr><td colSpan={6} className="p-10 text-center text-muted-foreground">Nenhum produto encontrado.</td></tr> : (products ?? []).map((product) => {
        const owner = product.owner as unknown as { email: string; store_name: string | null } | null;
        return <tr key={product.id} className="border-b last:border-0"><td className="p-4 font-medium">{product.name}</td><td className="p-4"><p>{owner?.store_name || '—'}</p><p className="text-xs text-muted-foreground">{owner?.email}</p></td><td className="p-4">{formatCurrency(product.amount, product.currency)}</td><td className="p-4"><Badge variant={product.active ? 'success' : 'secondary'}>{product.active ? 'Ativo' : 'Inativo'}</Badge></td><td className="p-4">{formatDate(product.created_at)}</td><td className="max-w-52 truncate p-4 text-xs text-muted-foreground">{product.payment_link_url}</td></tr>;
      })}</tbody></table></div></CardContent></Card></div>;
}
