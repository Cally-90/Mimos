import { requireUser } from '@/lib/supabase/server';
import { getSalesList, parseSalesFilters } from '@/lib/dashboard';
import { SalesExplorer } from '@/components/dashboard/sales-explorer';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Vendas' };

export default async function SalesPage() {
  const { supabase, user } = await requireUser();
  if (!user) return null;
  const filters = parseSalesFilters(new URLSearchParams());
  const [sales, products] = await Promise.all([
    getSalesList(supabase, user.id, filters),
    supabase.from('products').select('id, name').eq('owner_id', user.id).order('name')
  ]);
  return <SalesExplorer initialRows={sales.rows} initialCount={sales.count} initialFilters={filters} products={products.data ?? []} />;
}
