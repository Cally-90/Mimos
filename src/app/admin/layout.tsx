import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/supabase/server';
import { AdminNav } from '@/components/admin/nav';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, isAdmin } = await requireAdmin();
  if (!user) redirect('/login?next=/admin');
  if (!isAdmin) redirect('/dashboard');
  return <div className="min-h-screen bg-muted/20"><AdminNav /><main className="mx-auto max-w-[1400px] px-4 py-6 sm:py-8">{children}</main></div>;
}
