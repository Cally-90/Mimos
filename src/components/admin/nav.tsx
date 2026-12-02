'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft, BarChart3, Boxes, ClipboardList, LayoutDashboard, Settings, Users, Wallet } from 'lucide-react';
import { Logo } from '@/components/logo';
import { ThemeToggle } from '@/components/theme-toggle';
import { cn } from '@/lib/utils';

const items = [
  { href: '/admin', label: 'Visão geral', icon: LayoutDashboard },
  { href: '/admin/clients', label: 'Clientes', icon: Users },
  { href: '/admin/withdrawals', label: 'Saques', icon: Wallet },
  { href: '/admin/products', label: 'Produtos', icon: Boxes },
  { href: '/admin/sales', label: 'Vendas', icon: BarChart3 },
  { href: '/admin/settings', label: 'Configurações', icon: Settings },
  { href: '/admin/audit', label: 'Auditoria', icon: ClipboardList }
];

export function AdminNav() {
  const pathname = usePathname();
  const router = useRouter();
  async function logout() { await fetch('/api/auth/logout', { method: 'POST' }); router.push('/login'); router.refresh(); }
  return <header className="sticky top-0 z-40 border-b bg-zinc-950 text-zinc-100">
    <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between gap-3 px-4"><div className="flex items-center gap-3"><Logo href="/admin" /><span className="rounded bg-primary px-2 py-0.5 text-xs font-semibold">ADMIN</span></div>
      <div className="flex items-center gap-2"><Link href="/dashboard" className="hidden items-center gap-1 text-xs text-zinc-400 hover:text-white sm:flex"><ArrowLeft className="h-3 w-3" />Área de cliente</Link><ThemeToggle /><button onClick={logout} className="text-xs text-zinc-400 hover:text-white">Sair</button></div></div>
    <nav className="flex gap-1 overflow-x-auto border-t border-zinc-800 px-3 py-2" aria-label="Navegação admin">
      {items.map((item) => { const active = item.href === '/admin' ? pathname === item.href : pathname.startsWith(item.href); return <Link key={item.href} href={item.href}
        className={cn('flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-1.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-white', active && 'bg-zinc-800 text-white')}>
        <item.icon className="h-3.5 w-3.5" />{item.label}</Link>; })}</nav>
  </header>;
}
