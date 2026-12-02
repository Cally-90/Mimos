import { requireUser } from '@/lib/supabase/server';
import { SettingsManager, type ProfileSettings } from '@/components/dashboard/settings-manager';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Definições' };

export default async function SettingsPage({ searchParams }: { searchParams: { stripe?: string } }) {
  const { profile } = await requireUser();
  if (!profile) return null;
  return <SettingsManager profile={profile as ProfileSettings} stripeNotice={searchParams.stripe} />;
}
