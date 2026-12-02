import { requireAdmin } from '@/lib/supabase/server';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDate } from '@/lib/utils';

export const metadata = { title: 'Admin · Auditoria' };

export default async function AuditPage() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.from('audit_log')
    .select('id, action, entity_type, entity_id, metadata, ip, created_at, admin:profiles!audit_log_admin_id_fkey(email)')
    .order('created_at', { ascending: false }).limit(300);
  if (error) throw new Error(error.message);
  return <div className="space-y-5"><div><h1 className="text-2xl font-bold sm:text-3xl">Registo de auditoria</h1><p className="mt-1 text-sm text-muted-foreground">Imutável: quem fez o quê e quando. Não existe UPDATE ou DELETE para os papéis da aplicação.</p></div>
    <Card><CardHeader><CardTitle>Eventos administrativos</CardTitle><CardDescription>Últimos 300 registos.</CardDescription></CardHeader><CardContent><div className="overflow-x-auto"><table className="w-full min-w-[900px] text-sm"><thead><tr className="border-b text-left text-muted-foreground"><th className="pb-3">Data</th><th className="pb-3">Admin</th><th className="pb-3">Ação</th><th className="pb-3">Entidade</th><th className="pb-3">Detalhes</th><th className="pb-3">IP</th></tr></thead>
      <tbody>{(data ?? []).length === 0 ? <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">Ainda não há ações auditadas.</td></tr> : (data ?? []).map((entry) => {
        const admin = entry.admin as unknown as { email: string } | null;
        return <tr key={entry.id} className="border-b last:border-0"><td className="py-3">{formatDate(entry.created_at)}</td><td className="py-3">{admin?.email ?? 'sistema'}</td><td className="py-3 font-medium">{entry.action}</td><td className="py-3">{entry.entity_type}<p className="max-w-40 truncate font-mono text-xs text-muted-foreground">{entry.entity_id}</p></td><td className="max-w-xs truncate py-3 font-mono text-xs">{JSON.stringify(entry.metadata)}</td><td className="py-3 text-xs text-muted-foreground">{entry.ip ?? '—'}</td></tr>;
      })}</tbody></table></div></CardContent></Card></div>;
}
