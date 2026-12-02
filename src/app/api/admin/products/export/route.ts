import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/supabase/server';
import { toCsv } from '@/lib/utils';

export async function GET(request: NextRequest) {
  const { supabase, isAdmin } = await requireAdmin();
  if (!isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 });
  let query = supabase.from('products').select('id, name, amount, currency, active, payment_link_url, created_at, owner:profiles!products_owner_id_fkey(email)').order('created_at', { ascending: false }).limit(10_000);
  const q = request.nextUrl.searchParams.get('q')?.replace(/[%,*()]/g, '');
  const status = request.nextUrl.searchParams.get('status');
  if (q) query = query.ilike('name', `%${q}%`);
  if (status === 'active') query = query.eq('active', true);
  if (status === 'inactive') query = query.eq('active', false);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: 'Falha na exportação.' }, { status: 500 });
  const csv = toCsv((data ?? []).map((product) => ({
    id: product.id,
    produto: product.name.replace(/^[=+\-@]/, "'"),
    vendedor: (product.owner as unknown as { email: string } | null)?.email ?? '',
    valor_centimos: product.amount,
    moeda: product.currency,
    ativo: product.active ? 'sim' : 'nao',
    link: product.payment_link_url,
    criado_em: product.created_at
  })));
  return new NextResponse(`\uFEFF${csv}`, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="produtos.csv"' } });
}