import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/supabase/server';
import { DashboardNav } from '@/components/dashboard/nav';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await requireUser();
  if (!user || !profile) redirect('/login');
  if (profile.status === 'suspended') redirect('/conta-suspensa');
  return (
    <div className="min-h-screen bg-muted/20">
      <DashboardNav admin={profile.role === 'admin'} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:py-8">{children}</main>
    </div>
  );
}
