import { NextResponse, type NextRequest } from 'next/server';
import { requireUser } from '@/lib/supabase/server';
import { getSalesList, parseSalesFilters } from '@/lib/dashboard';
import { genericError, logServerError } from '@/lib/security';
import { toCsv } from '@/lib/utils';

function csvSafe(value: string | null): string {
  if (!value) return '';
  return /^[=+\-@]/.test(value) ? `'${value}` : value;
}

export async function GET(request: NextRequest) {
  const { supabase, user } = await requireUser();
  if (!user) return genericError('Sessão inválida.', 401);
  try {
    const filters = parseSalesFilters(request.nextUrl.searchParams);
    const { rows } = await getSalesList(supabase, user.id, filters, false);
    const csv = toCsv(rows.map((sale) => ({
      id: sale.id,
      data: sale.created_at,
      produto: csvSafe(sale.products?.name ?? ''),
      cliente: csvSafe(sale.customer_email),
      estado: sale.status,
      valor_bruto_centimos: sale.amount,
      comissao_centimos: sale.platform_fee,
      reembolso_centimos: sale.amount_refunded,
      moeda: sale.currency,
      payment_intent: sale.stripe_payment_intent_id
    })));
    return new NextResponse(`\uFEFF${csv}`, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="vendas-${new Date().toISOString().slice(0, 10)}.csv"`,
        'Cache-Control': 'private, no-store'
      }
    });
  } catch (error) {
    logServerError('sales_export', error);
    return genericError('Não foi possível exportar as vendas.');
  }
}