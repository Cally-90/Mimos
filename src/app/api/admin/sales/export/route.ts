import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/supabase/server';
import { toCsv } from '@/lib/utils';

function safe(value: string | null): string {
  if (!value) return '';
  return /^[=+\-@]/.test(value) ? `'${value}` : value;
}

export async function GET(request: NextRequest) {
  const { supabase, isAdmin } = await requireAdmin();
  if (!isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 });
  const params = request.nextUrl.searchParams;
  let query = supabase.from('sales')
    .select('id, amount, platform_fee, amount_refunded, currency, status, customer_email, created_at, product:products(name), owner:profiles!sales_owner_id_fkey(email)')
    .order('created_at', { ascending: false }).limit(10_000);
  const status = params.get('status');
  const from = params.get('from');
  const to = params.get('to');
  const q = params.get('q')?.replace(/[%,*()]/g, '');
  if (status) query = query.eq('status', status);
  if (from) query = query.gte('created_at', new Date(`${from}T00:00:00`).toISOString());
  if (to) query = query.lte('created_at', new Date(`${to}T23:59:59`).toISOString());
  if (q) query = query.ilike('customer_email', `%${q}%`);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: 'Falha na exportação.' }, { status: 500 });
  const csv = toCsv((data ?? []).map((sale) => ({
    id: sale.id,
    data: sale.created_at,
    produto: safe((sale.product as unknown as { name: string } | null)?.name ?? ''),
    vendedor: (sale.owner as unknown as { email: string } | null)?.email ?? '',
    cliente: safe(sale.customer_email),
    estado: sale.status,
    bruto_centimos: sale.amount,
    comissao_centimos: sale.platform_fee,
    reembolso_centimos: sale.amount_refunded,
    moeda: sale.currency
  })));
  return new NextResponse(`\uFEFF${csv}`, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="vendas-plataforma.csv"' } });
}