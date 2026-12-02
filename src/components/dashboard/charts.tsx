'use client';

import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCurrency } from '@/lib/utils';
import type { DashboardPayload } from '@/lib/dashboard';

export function RevenueChart({ data, currency }: { data: DashboardPayload['series']; currency: string }) {
  return (
    <Card className="min-w-0">
      <CardHeader><CardTitle>Receita ao longo do tempo</CardTitle><CardDescription>Valores brutos e líquidos no período.</CardDescription></CardHeader>
      <CardContent className="h-72">
        {data.length === 0 ? <EmptyChart /> : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
              <defs>
                <linearGradient id="gross" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="bucket" tickFormatter={(value: string) => new Intl.DateTimeFormat('pt-PT', { day: '2-digit', month: 'short' }).format(new Date(value))} tick={{ fontSize: 11 }} />
              <YAxis tickFormatter={(value: number) => formatCurrency(value, currency)} tick={{ fontSize: 10 }} width={80} />
              <Tooltip formatter={(value) => formatCurrency(Number(value), currency)} labelFormatter={(value) => new Intl.DateTimeFormat('pt-PT', { dateStyle: 'long' }).format(new Date(String(value)))} />
              <Area type="monotone" dataKey="gross" name="Bruto" stroke="hsl(var(--primary))" fill="url(#gross)" strokeWidth={2} />
              <Area type="monotone" dataKey="net" name="Líquido" stroke="#10b981" fill="transparent" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}

export function ProductChart({ data, currency }: { data: DashboardPayload['productBreakdown']; currency: string }) {
  return (
    <Card className="min-w-0">
      <CardHeader><CardTitle>Vendas por produto</CardTitle><CardDescription>Receita bruta por produto.</CardDescription></CardHeader>
      <CardContent className="h-72">
        {data.length === 0 ? <EmptyChart /> : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="productName" tick={{ fontSize: 10 }} interval={0} angle={-18} textAnchor="end" height={60} />
              <YAxis tickFormatter={(value: number) => formatCurrency(value, currency)} tick={{ fontSize: 10 }} width={80} />
              <Tooltip formatter={(value) => formatCurrency(Number(value), currency)} />
              <Bar dataKey="gross" name="Receita" fill="hsl(var(--primary))" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}

function EmptyChart() {
  return <div className="flex h-full items-center justify-center text-center text-sm text-muted-foreground">Sem dados suficientes para desenhar o gráfico.</div>;
}
