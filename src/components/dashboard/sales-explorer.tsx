'use client';

import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { SalesTable } from '@/components/dashboard/sales-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { SaleListItem, SalesFilters } from '@/lib/dashboard';

export function SalesExplorer({
  initialRows,
  initialCount,
  initialFilters,
  products
}: {
  initialRows: SaleListItem[];
  initialCount: number;
  initialFilters: SalesFilters;
  products: Array<{ id: string; name: string }>;
}) {
  const [rows, setRows] = useState(initialRows);
  const [count, setCount] = useState(initialCount);
  const [filters, setFilters] = useState(initialFilters);
  const [from, setFrom] = useState(initialFilters.from?.slice(0, 10) ?? '');
  const [to, setTo] = useState(initialFilters.to?.slice(0, 10) ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== '') params.set(key, String(value));
    });
    setLoading(true);
    fetch(`/api/sales?${params}`, { signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json() as { rows?: SaleListItem[]; count?: number; filters?: SalesFilters; error?: string };
        if (!response.ok) throw new Error(payload.error);
        setRows(payload.rows ?? []);
        setCount(payload.count ?? 0);
      })
      .catch((reason: unknown) => {
        if (reason instanceof Error && reason.name !== 'AbortError') setError(reason.message);
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filters]);

  const exportUrl = useMemo(() => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== '') params.set(key, String(value));
    });
    return `/api/sales/export?${params}`;
  }, [filters]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div><h1 className="text-2xl font-bold sm:text-3xl">Vendas</h1>
          <p className="mt-1 text-sm text-muted-foreground">Filtre, ordene e exporte o histórico completo.</p></div>
        <Button variant="outline" onClick={() => { window.location.href = exportUrl; }}><Download className="h-4 w-4" />Exportar CSV</Button>
      </div>
      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4">
        <label className="text-xs font-medium">De<Input type="date" className="mt-1" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
        <label className="text-xs font-medium">Até<Input type="date" className="mt-1" value={to} onChange={(event) => setTo(event.target.value)} /></label>
        <Button variant="secondary" onClick={() => {
          if (!from || !to) { setError('Selecione as duas datas.'); return; }
          setError(null);
          setFilters((current) => ({
            ...current,
            period: 'custom',
            from: new Date(`${from}T00:00:00`).toISOString(),
            to: new Date(`${to}T23:59:59`).toISOString(),
            page: 1
          }));
        }}>Aplicar datas</Button>
      </div>
      {error ? <div role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div> : null}
      <SalesTable rows={rows} count={count} filters={filters} loading={loading} error={null}
        products={products} showProductFilter onChange={(patch) => setFilters((current) => ({ ...current, ...patch }))} />
    </div>
  );
}
