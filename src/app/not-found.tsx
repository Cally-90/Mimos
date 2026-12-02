import Link from 'next/link';
import { Logo } from '@/components/logo';
import { buttonVariants } from '@/components/ui/button';

export default function NotFound() {
  return <main className="flex min-h-screen flex-col items-center justify-center p-6 text-center"><Logo /><h1 className="mt-8 text-4xl font-bold">404</h1>
    <p className="mt-2 text-muted-foreground">A página que procura não existe ou foi movida.</p>
    <Link href="/" className={buttonVariants({ className: 'mt-6' })}>Voltar ao início</Link></main>;
}
