import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { requireUser } from '@/lib/supabase/server';
import { SaleStatusBadge } from '@/components/dashboard/sales-table';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCurrency, formatDate } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export default async function SaleDetailPage({ params }: { params: { id: string } }) {
  const { supabase, user } = await requireUser();
  if (!user) return null;
  const { data: sale } = await supabase.from('sales')
    .select('*, products(name, description, payment_link_url)')
    .eq('id', params.id).eq('owner_id', user.id).single();
  if (!sale) notFound();
  const product = sale.products as { name: string; description: string; payment_link_url: string } | null;
  const net = sale.amount - sale.platform_fee;
  const stripeBase = process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_') ? 'https://dashboard.stripe.com' : 'https://dashboard.stripe.com/test';
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/dashboard/sales" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />Voltar às vendas</Link>
      <Card>
        <CardHeader><div className="flex items-start justify-between gap-3"><div><CardTitle className="text-2xl">{formatCurrency(sale.amount, sale.currency)}</CardTitle>
          <CardDescription>Venda de {formatDate(sale.created_at)}</CardDescription></div><SaleStatusBadge status={sale.status} /></div></CardHeader>
        <CardContent className="space-y-6">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail label="Produto" value={product?.name ?? sale.product_name ?? '—'} />
            <Detail label="Email do cliente" value={sale.customer_email ?? '—'} />
            <Detail label="Valor bruto" value={formatCurrency(sale.amount, sale.currency)} />
            <Detail label="Comissão da plataforma" value={formatCurrency(sale.platform_fee, sale.currency)} />
            <Detail label="Crédito líquido" value={formatCurrency(net, sale.currency)} />
            <Detail label="Reembolsado" value={formatCurrency(sale.amount_refunded, sale.currency)} />
            <Detail label="Checkout Session" value={sale.stripe_session_id} mono />
            <Detail label="Payment Intent" value={sale.stripe_payment_intent_id ?? '—'} mono />
          </dl>
          {sale.stripe_payment_intent_id ? <a className="text-sm text-primary underline" target="_blank" rel="noopener noreferrer"
            href={`${stripeBase}/payments/${sale.stripe_payment_intent_id}`}>Abrir na Stripe</a> : null}
        </CardContent>
      </Card>
    </div>
  );
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return <div><dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
    <dd className={mono ? 'mt-1 break-all font-mono text-xs' : 'mt-1 break-words text-sm font-medium'}>{value}</dd></div>;
}
