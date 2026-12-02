import type { SupabaseClient } from '@supabase/supabase-js';
import { salesFilterSchema } from '@/lib/validations';
import { getBusinessSettings } from '@/lib/money';
import { z } from 'zod';

export type SalesFilters = z.infer<typeof salesFilterSchema>;

export interface SaleListItem {
  id: string;
  product_id: string;
  amount: number;
  platform_fee: number;
  amount_refunded: number;
  currency: string;
  customer_email: string | null;
  status: string;
  created_at: string;
  stripe_payment_intent_id: string | null;
  products: { name: string } | null;
}

export interface WalletRow {
  currency: string;
  available: number;
  held: number;
  pending_withdrawals: number;
}

export interface DashboardPayload {
  filters: SalesFilters;
  range: { from: string; to: string };
  summary: {
    gross: number;
    refunds: number;
    net: number;
    salesCount: number;
    averageTicket: number;
    conversion: number;
  };
  series: Array<{ bucket: string; gross: number; net: number; salesCount: number }>;
  productBreakdown: Array<{ productId: string; productName: string; gross: number; salesCount: number; conversion: number }>;
  wallets: WalletRow[];
  volume: Array<{ currency: string; volume: number }>;
  metaVolume: number;
  sales: SaleListItem[];
  salesCount: number;
}

export function resolveDateRange(filters: SalesFilters): { from: Date; to: Date } {
  const to = filters.period === 'custom' && filters.to ? new Date(filters.to) : new Date();
  if (filters.period === 'custom' && filters.from) {
    const from = new Date(filters.from);
    if (from > to || to.getTime() - from.getTime() > 3 * 366 * 86_400_000) {
      throw new Error('invalid_date_range');
    }
    return { from, to };
  }
  const days = filters.period === '7d' ? 7 : filters.period === '90d' ? 90 : filters.period === '12m' ? 365 : 30;
  return { from: new Date(to.getTime() - days * 86_400_000), to };
}

export function parseSalesFilters(params: URLSearchParams): SalesFilters {
  return salesFilterSchema.parse({
    period: params.get('period') ?? undefined,
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
    productId: params.get('productId') ?? undefined,
    status: params.get('status') ?? undefined,
    search: params.get('search') ?? undefined,
    page: params.get('page') ?? undefined,
    pageSize: params.get('pageSize') ?? undefined,
    sort: params.get('sort') ?? undefined,
    direction: params.get('direction') ?? undefined
  });
}

export async function getSalesList(
  supabase: SupabaseClient,
  userId: string,
  filters: SalesFilters,
  paginate = true
): Promise<{ rows: SaleListItem[]; count: number }> {
  const { from, to } = resolveDateRange(filters);
  let query = supabase
    .from('sales')
    .select('id, product_id, amount, platform_fee, amount_refunded, currency, customer_email, status, created_at, stripe_payment_intent_id, products(name)', { count: 'exact' })
    .eq('owner_id', userId)
    .gte('created_at', from.toISOString())
    .lte('created_at', to.toISOString());

  if (filters.productId) query = query.eq('product_id', filters.productId);
  if (filters.status !== 'all') query = query.eq('status', filters.status);
  const cleanSearch = filters.search.replace(/[%,*()]/g, '').trim();
  if (cleanSearch) query = query.ilike('customer_email', `%${cleanSearch}%`);

  query = query.order(filters.sort, { ascending: filters.direction === 'asc' });
  if (paginate) {
    const start = (filters.page - 1) * filters.pageSize;
    query = query.range(start, start + filters.pageSize - 1);
  } else {
    query = query.limit(10_000);
  }

  const { data, count, error } = await query;
  if (error) throw new Error(error.message);
  return { rows: (data ?? []) as unknown as SaleListItem[], count: count ?? 0 };
}

export async function getDashboardData(
  supabase: SupabaseClient,
  userId: string,
  filters: SalesFilters,
  granularity: 'day' | 'week' | 'month' = 'day'
): Promise<DashboardPayload> {
  const { from, to } = resolveDateRange(filters);
  const fromIso = from.toISOString();
  const toIso = to.toISOString();

  const [summaryResult, seriesResult, productsResult, walletsResult, volumeResult, salesResult, settings] = await Promise.all([
    supabase.rpc('dashboard_summary', { p_from: fromIso, p_to: toIso }).single(),
    supabase.rpc('dashboard_timeseries', { p_from: fromIso, p_to: toIso, p_granularity: granularity }),
    supabase.rpc('dashboard_product_breakdown', { p_from: fromIso, p_to: toIso }),
    supabase.rpc('get_wallet_summary'),
    supabase.from('client_volume').select('currency, volume').eq('user_id', userId),
    getSalesList(supabase, userId, filters),
    getBusinessSettings(supabase)
  ]);

  if (summaryResult.error) throw new Error(summaryResult.error.message);
  if (seriesResult.error) throw new Error(seriesResult.error.message);
  if (productsResult.error) throw new Error(productsResult.error.message);
  if (walletsResult.error) throw new Error(walletsResult.error.message);
  if (volumeResult.error) throw new Error(volumeResult.error.message);

  const summary = summaryResult.data as {
    gross: number; refunds: number; net: number; sales_count: number; average_ticket: number; conversion: number;
  };
  return {
    filters,
    range: { from: fromIso, to: toIso },
    summary: {
      gross: Number(summary.gross),
      refunds: Number(summary.refunds),
      net: Number(summary.net),
      salesCount: Number(summary.sales_count),
      averageTicket: Number(summary.average_ticket),
      conversion: Number(summary.conversion)
    },
    series: ((seriesResult.data ?? []) as Array<{ bucket: string; gross: number; net: number; sales_count: number }>).map((row) => ({
      bucket: row.bucket,
      gross: Number(row.gross),
      net: Number(row.net),
      salesCount: Number(row.sales_count)
    })),
    productBreakdown: ((productsResult.data ?? []) as Array<{
      product_id: string; product_name: string; gross: number; sales_count: number; conversion: number;
    }>).map((row) => ({
      productId: row.product_id,
      productName: row.product_name,
      gross: Number(row.gross),
      salesCount: Number(row.sales_count),
      conversion: Number(row.conversion)
    })),
    wallets: ((walletsResult.data ?? []) as WalletRow[]).map((row) => ({
      currency: row.currency,
      available: Number(row.available),
      held: Number(row.held),
      pending_withdrawals: Number(row.pending_withdrawals)
    })),
    volume: ((volumeResult.data ?? []) as Array<{ currency: string; volume: number }>).map((row) => ({
      currency: row.currency, volume: Number(row.volume)
    })),
    metaVolume: settings.metaVolume,
    sales: salesResult.rows,
    salesCount: salesResult.count
  };
}
