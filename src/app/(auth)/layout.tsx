import Link from 'next/link';
import { Logo } from '@/components/logo';
import { ThemeToggle } from '@/components/theme-toggle';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <header className="flex h-16 items-center justify-between px-4 sm:px-8"><Logo /><ThemeToggle /></header>
      <main className="flex flex-1 items-center justify-center px-4 py-8">{children}</main>
      <footer className="p-4 text-center text-xs text-muted-foreground"><Link href="/termos" className="hover:underline">Termos</Link> · <Link href="/privacidade" className="hover:underline">Privacidade</Link></footer>
    </div>
  );
}
