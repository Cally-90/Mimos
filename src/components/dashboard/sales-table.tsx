'use client';

import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, Skeleton } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { formatCurrency, formatDate } from '@/lib/utils';
import type { SaleListItem, SalesFilters } from '@/lib/dashboard';

const statusLabels: Record<string, string> = {
  paid: 'Paga', pending: 'Pendente', expired: 'Expirada', failed: 'Falhou',
  partially_refunded: 'Reembolso parcial', refunded: 'Reembolsada'
};

export function SaleStatusBadge({ status }: { status: string }) {
  const variant = status === 'paid' ? 'success' : status === 'failed' || status === 'expired'
    ? 'destructive' : status.includes('refunded') ? 'warning' : 'secondary';
  return <Badge variant={variant}>{statusLabels[status] ?? status}</Badge>;
}

export interface SalesTableProps {
  rows: SaleListItem[];
  count: number;
  filters: SalesFilters;
  loading?: boolean;
  error?: string | null;
  products?: Array<{ id: string; name: string }>;
  showProductFilter?: boolean;
  onChange: (patch: Partial<SalesFilters>) => void;
}

export function SalesTable({
  rows, count, filters, loading, error, products = [], showProductFilter, onChange
}: SalesTableProps) {
  const pages = Math.max(1, Math.ceil(count / filters.pageSize));
  const toggleSort = (column: SalesFilters['sort']) => {
    onChange({
      sort: column,
      direction: filters.sort === column && filters.direction === 'desc' ? 'asc' : 'desc',
      page: 1
    });
  };
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div><CardTitle>Vendas</CardTitle><CardDescription>{count} resultado(s) no período.</CardDescription></div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input aria-label="Pesquisar por email do cliente" className="pl-9 sm:w-56" placeholder="Email do cliente"
                value={filters.search} onChange={(event) => onChange({ search: event.target.value, page: 1 })} />
            </div>
            <Select aria-label="Filtrar por estado" value={filters.status}
              onChange={(event) => onChange({ status: event.target.value as SalesFilters['status'], page: 1 })}>
              <option value="all">Todos os estados</option>
              {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
            {showProductFilter ? (
              <Select aria-label="Filtrar por produto" value={filters.productId ?? ''}
                onChange={(event) => onChange({ productId: event.target.value || undefined, page: 1 })}>
                <option value="">Todos os produtos</option>
                {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
              </Select>
            ) : null}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {error ? <div role="alert" className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">{error}</div> : null}
        {loading ? (
          <div className="space-y-3" aria-label="A carregar vendas">
            {Array.from({ length: 5 }).map((_, index) => <Skeleton key={index} className="h-12 w-full" />)}
          </div>
        ) : rows.length === 0 ? (
          <div className="py-12 text-center">
            <p className="font-medium">Ainda não há vendas neste período</p>
            <p className="mt-1 text-sm text-muted-foreground">Partilhe um link de pagamento para começar a vender.</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="pb-3 font-medium"><button onClick={() => toggleSort('created_at')} className="inline-flex items-center gap-1">Data {filters.sort === 'created_at' ? filters.direction === 'desc' ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" /> : null}</button></th>
                    <th className="pb-3 font-medium">Produto</th>
                    <th className="pb-3 font-medium"><button onClick={() => toggleSort('customer_email')} className="inline-flex items-center gap-1">Cliente {filters.sort === 'customer_email' ? filters.direction === 'desc' ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" /> : null}</button></th>
                    <th className="pb-3 font-medium">Estado</th>
                    <th className="pb-3 text-right font-medium"><button onClick={() => toggleSort('amount')} className="inline-flex items-center gap-1">Valor {filters.sort === 'amount' ? filters.direction === 'desc' ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" /> : null}</button></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((sale) => (
                    <tr key={sale.id} className="border-b last:border-0 hover:bg-muted/40">
                      <td className="py-3"><a className="hover:text-primary" href={`/dashboard/sales/${sale.id}`}>{formatDate(sale.created_at)}</a></td>
                      <td className="py-3">{sale.products?.name ?? 'Produto'}</td>
                      <td className="py-3 text-muted-foreground">{sale.customer_email ?? '—'}</td>
                      <td className="py-3"><SaleStatusBadge status={sale.status} /></td>
                      <td className="py-3 text-right font-medium">{formatCurrency(sale.amount, sale.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground">Página {filters.page} de {pages}</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={filters.page <= 1} onClick={() => onChange({ page: filters.page - 1 })}><ChevronLeft className="h-4 w-4" />Anterior</Button>
                <Button variant="outline" size="sm" disabled={filters.page >= pages} onClick={() => onChange({ page: filters.page + 1 })}>Seguinte<ChevronRight className="h-4 w-4" /></Button>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
