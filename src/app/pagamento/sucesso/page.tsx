import Link from 'next/link';
import { CheckCircle2, Clock } from 'lucide-react';
import { getStripe } from '@/lib/stripe/server';
import { Logo } from '@/components/logo';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { buttonVariants } from '@/components/ui/button';
import { formatCurrency } from '@/lib/utils';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Estado do pagamento' };

export default async function PaymentSuccessPage({ searchParams }: { searchParams: { session_id?: string } }) {
  let paid = false;
  let amount: number | null = null;
  let currency = 'eur';
  if (searchParams.session_id?.startsWith('cs_')) {
    try {
      const session = await getStripe().checkout.sessions.retrieve(searchParams.session_id);
      paid = session.payment_status === 'paid';
      amount = session.amount_total;
      currency = session.currency ?? currency;
    } catch {
      // Não revelamos detalhes de sessões inválidas.
    }
  }
  return <main className="flex min-h-screen items-center justify-center bg-muted/30 p-4"><Card className="w-full max-w-md text-center">
    <CardHeader><div className="mx-auto"><Logo /></div>
      {paid ? <CheckCircle2 className="mx-auto mt-6 h-14 w-14 text-emerald-500" /> : <Clock className="mx-auto mt-6 h-14 w-14 text-amber-500" />}
      <CardTitle className="pt-4 text-2xl">{paid ? 'Pagamento confirmado' : 'Pagamento em processamento'}</CardTitle>
      <CardDescription>{paid ? 'Obrigado! O vendedor já pode acompanhar esta venda no dashboard.' : 'Se o pagamento foi submetido, a confirmação chegará através da Stripe. Não repita o pagamento.'}</CardDescription>
    </CardHeader><CardContent className="space-y-5">{paid && amount !== null ? <p className="text-3xl font-bold">{formatCurrency(amount, currency)}</p> : null}
      <Link href="/" className={buttonVariants({ variant: 'outline' })}>Voltar ao início</Link></CardContent></Card></main>;
}
