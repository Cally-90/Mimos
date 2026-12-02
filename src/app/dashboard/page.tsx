import { requireUser } from '@/lib/supabase/server';
import { getDashboardData, parseSalesFilters } from '@/lib/dashboard';
import { DashboardClient } from '@/components/dashboard/dashboard-client';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const { supabase, user } = await requireUser();
  if (!user) return null;
  const filters = parseSalesFilters(new URLSearchParams());
  const [data, productsResult] = await Promise.all([
    getDashboardData(supabase, user.id, filters),
    supabase.from('products').select('id, name').eq('owner_id', user.id).order('name')
  ]);
  return <DashboardClient initialData={data} userId={user.id} products={productsResult.data ?? []} />;
}