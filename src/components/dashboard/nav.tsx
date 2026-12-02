'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { BarChart3, LayoutDashboard, Link2, Settings, Shield, Wallet } from 'lucide-react';
import { Logo } from '@/components/logo';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const items = [
  { href: '/dashboard', label: 'Visão geral', icon: LayoutDashboard },
  { href: '/dashboard/products', label: 'Produtos', icon: Link2 },
  { href: '/dashboard/sales', label: 'Vendas', icon: BarChart3 },
  { href: '/dashboard/withdrawals', label: 'Saques', icon: Wallet },
  { href: '/dashboard/settings', label: 'Definições', icon: Settings }
];

export function DashboardNav({ admin }: { admin: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }
  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4">
        <Logo href="/dashboard" />
        <nav className="hidden items-center gap-1 md:flex" aria-label="Navegação principal">
          {items.map((item) => {
            const active = item.href === '/dashboard' ? pathname === item.href : pathname.startsWith(item.href);
            return (
              <Link key={item.href} href={item.href} className={cn(
                'flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground',
                active && 'bg-accent text-foreground'
              )}>
                <item.icon className="h-4 w-4" />{item.label}
              </Link>
            );
          })}
          {admin ? <Link href="/admin" className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-primary"><Shield className="h-4 w-4" />Admin</Link> : null}
        </nav>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Button variant="ghost" size="sm" onClick={logout}>Sair</Button>
        </div>
      </div>
      <nav className="flex gap-1 overflow-x-auto border-t px-3 py-2 md:hidden" aria-label="Navegação móvel">
        {items.map((item) => {
          const active = item.href === '/dashboard' ? pathname === item.href : pathname.startsWith(item.href);
          return <Link key={item.href} href={item.href} className={cn(
            'whitespace-nowrap rounded-md px-3 py-1.5 text-xs text-muted-foreground', active && 'bg-accent font-medium text-foreground'
          )}>{item.label}</Link>;
        })}
      </nav>
    </header>
  );
}
