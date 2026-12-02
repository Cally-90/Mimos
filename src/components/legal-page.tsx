import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Logo } from '@/components/logo';

export function LegalPage({ title, updatedAt, sections }: {
  title: string;
  updatedAt: string;
  sections: Array<{ title: string; body: string }>;
}) {
  return (
    <div className="min-h-screen">
      <header className="border-b"><div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4"><Logo />
        <Link href="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />Início</Link></div></header>
      <main className="mx-auto max-w-4xl px-4 py-12"><h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Última atualização: {updatedAt}</p>
        <div className="mt-10 space-y-8">{sections.map((section) => <section key={section.title}><h2 className="text-lg font-semibold">{section.title}</h2><p className="mt-2 leading-7 text-muted-foreground">{section.body}</p></section>)}</div>
      </main>
    </div>
  );
}
