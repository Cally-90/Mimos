'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, CircleDollarSign, Receipt, ShoppingCart, TrendingUp, Wallet } from 'lucide-react';
import { StatCard } from '@/components/dashboard/stat-card';
import { ProductChart, RevenueChart } from '@/components/dashboard/charts';
import { SalesTable } from '@/components/dashboard/sales-table';
import { PaymentProgress } from '@/components/payment-progress';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/card';
import { createClient } from '@/lib/supabase/client';
import type { DashboardPayload, SalesFilters } from '@/lib/dashboard';
import { cn, formatCurrency } from '@/lib/utils';

const periods = [
  { value: '7d', label: '7 dias' },
  { value: '30d', label: '30 dias' },
  { value: '90d', label: '90 dias' },
  { value: '12m', label: '12 meses' },
  { value: 'custom', label: 'Personalizado' }
] as const;

export function DashboardClient({
  initialData,
  userId,
  products
}: {
  initialData: DashboardPayload;
  userId: string;
  products: Array<{ id: string; name: string }>;
}) {
  const [data, setData] = useState(initialData);
  const [filters, setFilters] = useState<SalesFilters>(initialData.filters);
  const [granularity, setGranularity] = useState<'day' | 'week' | 'month'>('day');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshIndex, setRefreshIndex] = useState(0);

  const updateFilters = useCallback((patch: Partial<SalesFilters>) => {
    setFilters((current) => ({ ...current, ...patch }));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== '') params.set(key, String(value));
    });
    if (filters.period === 'custom') {
      if (!customFrom || !customTo) return;
      params.set('from', new Date(`${customFrom}T00:00:00`).toISOString());
      params.set('to', new Date(`${customTo}T23:59:59`).toISOString());
    }
    params.set('granularity', granularity);
    setLoading(true);
    setError(null);
    fetch(`/api/dashboard?${params.toString()}`, { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const payload = await response.json() as DashboardPayload & { error?: string };
        if (!response.ok) throw new Error(payload.error ?? 'Erro ao carregar dashboard.');
        setData(payload);
      })
      .catch((reason: unknown) => {
        if (reason instanceof Error && reason.name !== 'AbortError') setError(reason.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [filters, granularity, customFrom, customTo, refreshIndex]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel(`sales-${userId}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'sales', filter: `owner_id=eq.${userId}`
      }, () => setRefreshIndex((value) => value + 1))
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [userId]);

  const currency = data.wallets[0]?.currency ?? data.volume[0]?.currency ?? 'eur';
  const wallet = data.wallets.find((item) => item.currency === currency);
  const volume = data.volume.find((item) => item.currency === currency)?.volume ?? 0;
  const exportUrl = useMemo(() => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== '') params.set(key, String(value));
    });
    if (filters.period === 'custom' && customFrom && customTo) {
      params.set('from', new Date(`${customFrom}T00:00:00`).toISOString());
      params.set('to', new Date(`${customTo}T23:59:59`).toISOString());
    }
    return `/api/sales/export?${params.toString()}`;
  }, [filters, customFrom, customTo]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">O seu negócio</h1>
          <p className="mt-1 text-sm text-muted-foreground">Vendas, receita e saldo atualizados em tempo real.</p>
        </div>
        <div className="flex flex-wrap gap-1 rounded-lg border bg-background p-1" aria-label="Período">
          {periods.map((period) => (
            <button key={period.value} onClick={() => updateFilters({ period: period.value, page: 1 })}
              className={cn('rounded-md px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground',
                filters.period === period.value && 'bg-primary text-primary-foreground hover:text-primary-foreground')}>
              {period.label}
            </button>
          ))}
        </div>
      </div>

      {filters.period === 'custom' ? (
        <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4">
          <label className="text-sm">De<Input type="date" className="mt-1" value={customFrom} onChange={(event) => setCustomFrom(event.target.value)} /></label>
          <label className="text-sm">Até<Input type="date" className="mt-1" value={customTo} onChange={(event) => setCustomTo(event.target.value)} /></label>
        </div>
      ) : null}

      {error ? <div role="alert" className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">{error}</div> : null}

      <div className={cn('grid gap-4 sm:grid-cols-2 xl:grid-cols-3', loading && 'opacity-70')}>
        <StatCard title="Receita bruta" value={formatCurrency(data.summary.gross, currency)} detail={`${formatCurrency(data.summary.refunds, currency)} reembolsados`} icon={CircleDollarSign} />
        <StatCard title="Receita líquida" value={formatCurrency(data.summary.net, currency)} detail="Após comissão e reembolsos" icon={TrendingUp} />
        <StatCard title="Vendas" value={String(data.summary.salesCount)} detail="Pagamentos confirmados" icon={ShoppingCart} />
        <StatCard title="Ticket médio" value={formatCurrency(data.summary.averageTicket, currency)} icon={Receipt} />
        <StatCard title="Saldo disponível" value={formatCurrency(wallet?.available ?? 0, currency)}
          detail={`${formatCurrency(wallet?.held ?? 0, currency)} em retenção · ${formatCurrency(wallet?.pending_withdrawals ?? 0, currency)} em saque`} icon={Wallet} />
        <StatCard title="Conversão" value={`${data.summary.conversion.toFixed(2)}%`} detail="Sessões pagas / sessões totais" icon={Activity} />
      </div>

      <div className="flex justify-end gap-1" aria-label="Agrupamento do gráfico">
        {(['day', 'week', 'month'] as const).map((value) => (
          <button key={value} onClick={() => setGranularity(value)}
            className={cn('rounded-md px-3 py-1 text-xs text-muted-foreground', granularity === value && 'bg-accent font-medium text-foreground')}>
            {value === 'day' ? 'Diário' : value === 'week' ? 'Semanal' : 'Mensal'}
          </button>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        {loading && data.series.length === 0 ? <Skeleton className="h-96" /> : <RevenueChart data={data.series} currency={currency} />}
        {loading && data.productBreakdown.length === 0 ? <Skeleton className="h-96" /> : <ProductChart data={data.productBreakdown} currency={currency} />}
      </div>

      <PaymentProgress volume={volume} currency={currency} metaVolume={data.metaVolume} />

      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={() => { window.location.href = exportUrl; }}>Exportar CSV</Button>
      </div>
      <SalesTable rows={data.sales} count={data.salesCount} filters={filters} loading={loading && data.sales.length === 0}
        error={null} products={products} showProductFilter onChange={updateFilters} />
    </div>
  );
}
