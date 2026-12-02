import { requireUser } from '@/lib/supabase/server';
import { ProductManager, type ProductRow } from '@/components/dashboard/product-manager';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Produtos' };

export default async function ProductsPage() {
  const { supabase, user, profile } = await requireUser();
  if (!user || !profile) return null;
  const { data, error } = await supabase.from('products').select('*').eq('owner_id', user.id).order('created_at', { ascending: false });
  if (error) throw new Error('Não foi possível carregar os produtos.');
  return <ProductManager products={(data ?? []) as ProductRow[]} canCreate={Boolean(profile.charges_enabled && profile.stripe_account_id)} />;
}
