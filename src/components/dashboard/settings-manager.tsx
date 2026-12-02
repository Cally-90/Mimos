'use client';

import { FormEvent, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ExternalLink, KeyRound, LogOut, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { Alert, Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, Label } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';

export interface ProfileSettings {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  country: string | null;
  store_name: string | null;
  avatar_url: string | null;
  stripe_status: string;
  charges_enabled: boolean;
  payouts_enabled: boolean;
  notification_sales: boolean;
  notification_withdrawals: boolean;
}

async function parseResponse(response: Response): Promise<{ error?: string; message?: string; url?: string; redirectTo?: string }> {
  return await response.json() as { error?: string; message?: string; url?: string; redirectTo?: string };
}

export function SettingsManager({ profile, stripeNotice }: { profile: ProfileSettings; stripeNotice?: string }) {
  const router = useRouter();
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    stripeNotice === 'return' ? { type: 'success', text: 'Dados Stripe enviados. O estado será atualizado pelo webhook em instantes.' }
      : stripeNotice === 'refresh' ? { type: 'error', text: 'O onboarding Stripe expirou. Gere uma nova ligação.' } : null
  );
  const [saving, setSaving] = useState(false);
  const [avatar, setAvatar] = useState(profile.avatar_url);
  const [notifications, setNotifications] = useState({
    sales: profile.notification_sales,
    withdrawals: profile.notification_withdrawals
  });

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    const form = new FormData(event.currentTarget);
    const response = await fetch('/api/profile', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: form.get('fullName'), phone: form.get('phone'), country: form.get('country'),
        storeName: form.get('storeName'), notificationSales: notifications.sales,
        notificationWithdrawals: notifications.withdrawals
      })
    });
    const data = await parseResponse(response);
    setMessage({ type: response.ok ? 'success' : 'error', text: data.message ?? data.error ?? 'Falha ao guardar.' });
    setSaving(false);
    if (response.ok) router.refresh();
  }

  async function uploadAvatar(file: File) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setMessage({ type: 'error', text: 'Avatar inválido: use JPEG, PNG ou WebP até 5 MB.' });
      return;
    }
    setSaving(true);
    const body = new FormData();
    body.set('file', file);
    body.set('purpose', 'avatar');
    const uploadResponse = await fetch('/api/uploads', { method: 'POST', body });
    const upload = await parseResponse(uploadResponse);
    if (!uploadResponse.ok || !upload.url) {
      setMessage({ type: 'error', text: upload.error ?? 'Falha no upload.' });
      setSaving(false);
      return;
    }
    const response = await fetch('/api/profile/avatar', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: upload.url })
    });
    const data = await parseResponse(response);
    if (response.ok) { setAvatar(upload.url); setMessage({ type: 'success', text: 'Avatar atualizado.' }); router.refresh(); }
    else setMessage({ type: 'error', text: data.error ?? 'Falha ao guardar avatar.' });
    setSaving(false);
  }

  async function connectStripe() {
    setSaving(true);
    const response = await fetch('/api/stripe/connect', { method: 'POST' });
    const data = await parseResponse(response);
    if (response.ok && data.url) window.location.href = data.url;
    else { setMessage({ type: 'error', text: data.error ?? 'Falha ao ligar Stripe.' }); setSaving(false); }
  }

  async function changeEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const response = await fetch('/api/profile/email', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: form.get('email') })
    });
    const data = await parseResponse(response);
    setMessage({ type: response.ok ? 'success' : 'error', text: data.message ?? data.error ?? 'Falha.' });
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const response = await fetch('/api/auth/change-password', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        currentPassword: form.get('currentPassword'), password: form.get('password'), confirmation: form.get('confirmation')
      })
    });
    const data = await parseResponse(response);
    setMessage({ type: response.ok ? 'success' : 'error', text: data.message ?? data.error ?? 'Falha.' });
    if (response.ok) event.currentTarget.reset();
  }

  async function logoutAll() {
    const response = await fetch('/api/auth/logout-all', { method: 'POST' });
    const data = await parseResponse(response);
    window.location.href = data.redirectTo ?? '/login';
  }

  async function deleteAccount() {
    const confirmation = window.prompt('Para apagar definitivamente a conta, escreva APAGAR.');
    if (confirmation !== 'APAGAR') return;
    const response = await fetch('/api/account', { method: 'DELETE' });
    const data = await parseResponse(response);
    if (response.ok) window.location.href = data.redirectTo ?? '/';
    else setMessage({ type: 'error', text: data.error ?? 'Não foi possível apagar a conta.' });
  }

  const stripeVariant = profile.stripe_status === 'active' ? 'success' : profile.stripe_status === 'restricted' ? 'warning' : 'secondary';

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div><h1 className="text-2xl font-bold sm:text-3xl">Definições</h1>
        <p className="mt-1 text-sm text-muted-foreground">Perfil, segurança, notificações e recebimentos.</p></div>
      {message ? <Alert variant={message.type === 'error' ? 'destructive' : 'success'}>{message.text}</Alert> : null}

      <Card>
        <CardHeader><CardTitle>Conta Stripe Connect</CardTitle><CardDescription>Estado sincronizado pelo webhook account.updated.</CardDescription></CardHeader>
        <CardContent className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-2"><Badge variant={stripeVariant}>{profile.stripe_status === 'active' ? 'Ativa' : profile.stripe_status === 'restricted' ? 'Restrita' : 'Pendente'}</Badge>
            <div className="flex gap-4 text-xs text-muted-foreground"><span>Cobranças: {profile.charges_enabled ? 'ativas' : 'inativas'}</span><span>Levantamentos: {profile.payouts_enabled ? 'ativos' : 'inativos'}</span></div>
          </div>
          <Button onClick={connectStripe} loading={saving} variant={profile.stripe_status === 'active' ? 'outline' : 'default'}>
            <ShieldCheck className="h-4 w-4" />{profile.stripe_status === 'active' ? 'Atualizar dados Stripe' : 'Ativar recebimentos'}<ExternalLink className="h-3 w-3" />
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Perfil e loja</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={saveProfile} className="space-y-4">
            <div className="flex items-center gap-4">
              {avatar ? <Image src={avatar} alt="Avatar" width={64} height={64} className="h-16 w-16 rounded-full border object-cover" /> :
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-xl font-bold text-primary">{profile.full_name.charAt(0).toUpperCase() || 'M'}</div>}
              <label className="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent"><Upload className="h-4 w-4" />Alterar avatar
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadAvatar(file); }} />
              </label>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nome completo" name="fullName" defaultValue={profile.full_name} required />
              <Field label="Nome público da loja" name="storeName" defaultValue={profile.store_name ?? ''} />
              <Field label="Telefone" name="phone" defaultValue={profile.phone ?? ''} />
              <div className="space-y-2"><Label htmlFor="country">País (ISO)</Label>
                <Select id="country" name="country" defaultValue={profile.country ?? 'PT'}>
                  {['PT', 'BR', 'MZ', 'AO', 'US', 'GB', 'ES', 'FR', 'DE'].map((country) => <option key={country} value={country}>{country}</option>)}
                </Select></div>
            </div>
            <fieldset className="space-y-3 rounded-md border p-4"><legend className="px-1 text-sm font-medium">Notificações por email</legend>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={notifications.sales} onChange={(event) => setNotifications({ ...notifications, sales: event.target.checked })} />Novas vendas confirmadas</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={notifications.withdrawals} onChange={(event) => setNotifications({ ...notifications, withdrawals: event.target.checked })} />Mudanças de estado dos saques</label>
            </fieldset>
            <Button type="submit" loading={saving}>Guardar perfil</Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card><CardHeader><CardTitle>Alterar email</CardTitle><CardDescription>Atual: {profile.email}. Será necessária reconfirmação.</CardDescription></CardHeader>
          <CardContent><form onSubmit={changeEmail} className="space-y-3"><Label htmlFor="new-email">Novo email</Label><Input id="new-email" name="email" type="email" required /><Button type="submit">Enviar confirmação</Button></form></CardContent></Card>
        <Card><CardHeader><CardTitle>Alterar senha</CardTitle><CardDescription>Exigimos a senha atual por segurança.</CardDescription></CardHeader>
          <CardContent><form onSubmit={changePassword} className="space-y-3"><Input name="currentPassword" type="password" autoComplete="current-password" required placeholder="Senha atual" />
            <Input name="password" type="password" autoComplete="new-password" required minLength={10} placeholder="Nova senha" />
            <Input name="confirmation" type="password" autoComplete="new-password" required placeholder="Confirmar nova senha" />
            <Button type="submit"><KeyRound className="h-4 w-4" />Alterar senha</Button></form></CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Sessões e dados</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col justify-between gap-3 rounded-md border p-4 sm:flex-row sm:items-center"><div><p className="font-medium">Terminar todas as sessões</p><p className="text-sm text-muted-foreground">Inclui todos os dispositivos e browsers.</p></div><Button variant="outline" onClick={logoutAll}><LogOut className="h-4 w-4" />Terminar sessões</Button></div>
          <div className="flex flex-col justify-between gap-3 rounded-md border border-destructive/30 p-4 sm:flex-row sm:items-center"><div><p className="font-medium text-destructive">Apagar conta</p><p className="text-sm text-muted-foreground">Só disponível com saldo zero e sem saques pendentes.</p></div><Button variant="destructive" onClick={deleteAccount}><Trash2 className="h-4 w-4" />Apagar conta</Button></div>
        </CardContent>
      </Card>
    </div>
  );
}

function Field({ label, name, defaultValue, required }: { label: string; name: string; defaultValue: string; required?: boolean }) {
  return <div className="space-y-2"><Label htmlFor={name}>{label}</Label><Input id={name} name={name} defaultValue={defaultValue} required={required} /></div>;
}
