import Link from 'next/link';
import { XCircle } from 'lucide-react';
import { Logo } from '@/components/logo';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { buttonVariants } from '@/components/ui/button';

export const metadata = { title: 'Pagamento cancelado' };
export default function PaymentCancelledPage() {
  return <main className="flex min-h-screen items-center justify-center bg-muted/30 p-4"><Card className="w-full max-w-md text-center">
    <CardHeader><div className="mx-auto"><Logo /></div><XCircle className="mx-auto mt-6 h-14 w-14 text-muted-foreground" />
      <CardTitle className="pt-4">Pagamento cancelado</CardTitle><CardDescription>Não foi efetuada qualquer cobrança. Pode regressar à loja e tentar novamente.</CardDescription></CardHeader>
    <CardContent><Link href="/" className={buttonVariants({ variant: 'outline' })}>Voltar ao início</Link></CardContent></Card></main>;
}
