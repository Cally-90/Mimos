import Link from 'next/link';
import { ArrowRight, BadgeCheck, BarChart3, Check, CreditCard, Link2, ShieldCheck, Wallet } from 'lucide-react';
import { Logo } from '@/components/logo';
import { ThemeToggle } from '@/components/theme-toggle';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const commission = Math.min(50, Math.max(0, Number(process.env.COMMISSION_PERCENT ?? 10) || 10));

export default function LandingPage() {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
          <Logo />
          <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex" aria-label="Navegação">
            <a href="#como-funciona" className="hover:text-foreground">Como funciona</a>
            <a href="#precos" className="hover:text-foreground">Preços</a>
            <a href="#seguranca" className="hover:text-foreground">Segurança</a>
          </nav>
          <div className="flex items-center gap-2"><ThemeToggle /><Link href="/login" className="hidden text-sm font-medium sm:inline">Entrar</Link>
            <Link href="/register" className={buttonVariants({ size: 'sm' })}>Começar<ArrowRight className="h-4 w-4" /></Link></div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden border-b">
          <div className="grid-pattern absolute inset-0 opacity-40 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
          <div className="relative mx-auto grid max-w-7xl gap-12 px-4 py-20 lg:grid-cols-2 lg:items-center lg:py-28">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border bg-background px-3 py-1 text-xs font-medium"><BadgeCheck className="h-4 w-4 text-primary" />Pagamentos processados pela Stripe</div>
              <h1 className="text-balance text-4xl font-bold tracking-tight sm:text-6xl">Um link. <span className="text-primary">Uma venda.</span> Dinheiro no seu saldo.</h1>
              <p className="mt-6 max-w-xl text-lg text-muted-foreground">Crie um produto, partilhe o link por WhatsApp ou redes sociais e acompanhe cada pagamento num dashboard simples e seguro.</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row"><Link href="/register" className={buttonVariants({ size: 'lg' })}>Criar conta grátis<ArrowRight className="h-4 w-4" /></Link>
                <a href="#como-funciona" className={buttonVariants({ size: 'lg', variant: 'outline' })}>Ver como funciona</a></div>
              <p className="mt-4 text-xs text-muted-foreground">Sem mensalidade · Sem guardar dados de cartão · Comissão apenas sobre vendas pagas</p>
            </div>
            <Card className="relative mx-auto w-full max-w-md shadow-xl">
              <CardHeader><CardDescription>Link de pagamento</CardDescription><CardTitle className="text-2xl">O seu próximo produto</CardTitle></CardHeader>
              <CardContent className="space-y-5">
                <div className="flex items-center gap-3 rounded-lg border bg-muted/40 p-4"><Link2 className="h-5 w-5 text-primary" /><span className="truncate text-sm">mimos.app/pagar/o-seu-link</span></div>
                <div className="grid grid-cols-2 gap-3"><MiniStat label="Venda confirmada" value="Tempo real" /><MiniStat label="Comissão" value={`${commission}%`} /></div>
                <div className="rounded-lg bg-primary p-4 text-primary-foreground"><p className="text-sm opacity-80">Do link ao levantamento</p><p className="mt-1 font-semibold">Tudo num só lugar, sem folhas de cálculo.</p></div>
              </CardContent>
            </Card>
          </div>
        </section>

        <section id="como-funciona" className="mx-auto max-w-7xl px-4 py-20">
          <div className="mx-auto max-w-2xl text-center"><h2 className="text-3xl font-bold">Da ideia ao pagamento em três passos</h2><p className="mt-3 text-muted-foreground">Sem integrações complexas nem servidores para manter.</p></div>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            <Step number="01" icon={CreditCard} title="Crie o produto" text="Defina nome, preço, moeda e imagem. A Mimos cria o Product, Price e Payment Link na Stripe." />
            <Step number="02" icon={Link2} title="Partilhe o link" text="Copie o link ou envie por WhatsApp. O cliente paga no checkout seguro da Stripe." />
            <Step number="03" icon={Wallet} title="Receba o saldo" text="A venda entra no livro-razão, cumpre a retenção e fica disponível para pedir saque." />
          </div>
        </section>

        <section id="precos" className="border-y bg-muted/30 py-20">
          <div className="mx-auto grid max-w-5xl gap-8 px-4 lg:grid-cols-2 lg:items-center">
            <div><h2 className="text-3xl font-bold">Preço simples e transparente</h2><p className="mt-3 text-muted-foreground">Não cobramos mensalidade nem taxa de adesão. A comissão é calculada no servidor sobre cada venda confirmada.</p></div>
            <Card><CardHeader><CardTitle>Comissão por venda</CardTitle><CardDescription>O valor líquido fica visível antes do saque.</CardDescription></CardHeader>
              <CardContent><p className="text-5xl font-bold text-primary">{commission}%</p><ul className="mt-6 space-y-3 text-sm">
                {['Links de pagamento ilimitados', 'Dashboard e exportação CSV', 'Stripe Connect Express', 'Reembolsos refletidos no saldo'].map((item) => <li key={item} className="flex gap-2"><Check className="h-4 w-4 text-emerald-500" />{item}</li>)}
              </ul></CardContent></Card>
          </div>
        </section>

        <section id="seguranca" className="mx-auto max-w-7xl px-4 py-20">
          <div className="grid gap-8 md:grid-cols-3">
            <Feature icon={ShieldCheck} title="Dados de cartão nunca passam por nós" text="O checkout é alojado pela Stripe. Não armazenamos números de cartão ou códigos de segurança." />
            <Feature icon={BarChart3} title="Livro-razão auditável" text="Cada crédito, retenção, reembolso e saque é uma entrada imutável. O saldo nunca vem do browser." />
            <Feature icon={BadgeCheck} title="Controlos de acesso" text="RLS no Postgres, autenticação SSR, dupla proteção no admin e operações monetárias transacionais." />
          </div>
        </section>

        <section className="px-4 pb-20"><div className="mx-auto max-w-5xl rounded-2xl bg-primary px-6 py-12 text-center text-primary-foreground">
          <h2 className="text-3xl font-bold">Pronto para receber a próxima venda?</h2><p className="mx-auto mt-3 max-w-xl opacity-90">Crie a conta, confirme o email e ligue a sua conta Stripe Express.</p>
          <Link href="/register" className="mt-7 inline-flex h-11 items-center justify-center gap-2 rounded-md bg-background px-8 text-sm font-medium text-foreground hover:bg-background/90">Começar agora<ArrowRight className="h-4 w-4" /></Link>
        </div></section>
      </main>

      <footer className="border-t py-8"><div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-sm text-muted-foreground sm:flex-row"><Logo /><div className="flex gap-5"><Link href="/termos" className="hover:text-foreground">Termos</Link><Link href="/privacidade" className="hover:text-foreground">Privacidade</Link><a href="mailto:suporte@mimos.app" className="hover:text-foreground">Suporte</a></div><p>© {new Date().getFullYear()} Mimos</p></div></footer>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 font-semibold">{value}</p></div>;
}
function Step({ number, icon: Icon, title, text }: { number: string; icon: typeof CreditCard; title: string; text: string }) {
  return <Card><CardHeader><div className="flex items-center justify-between"><span className="text-sm font-bold text-primary">{number}</span><Icon className="h-5 w-5 text-primary" /></div><CardTitle className="pt-3">{title}</CardTitle></CardHeader><CardContent><p className="text-sm text-muted-foreground">{text}</p></CardContent></Card>;
}
function Feature({ icon: Icon, title, text }: { icon: typeof ShieldCheck; title: string; text: string }) {
  return <div><Icon className="h-7 w-7 text-primary" /><h3 className="mt-4 font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p></div>;
}
