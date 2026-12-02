import { requireAdmin } from '@/lib/supabase/server';
import { getBusinessSettings } from '@/lib/money';
import { AdminSettingsForm } from '@/components/admin/settings-form';

export const metadata = { title: 'Admin · Configurações' };
export default async function AdminSettingsPage() {
  const { supabase } = await requireAdmin();
  const settings = await getBusinessSettings(supabase);
  return <div className="mx-auto max-w-4xl space-y-5"><div><h1 className="text-2xl font-bold sm:text-3xl">Configurações globais</h1><p className="mt-1 text-sm text-muted-foreground">Comissão, retenção, limites e metas. Cada alteração é auditada.</p></div><AdminSettingsForm settings={settings} /></div>;
}
