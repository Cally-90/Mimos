'use client';

import { FormEvent, useState } from 'react';
import { Alert, Card, CardContent, CardDescription, CardHeader, CardTitle, Label } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { BusinessSettings } from '@/lib/money';

function money(value: string): number {
  const normalized = value.replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return NaN;
  const [units, decimals = ''] = normalized.split('.');
  return Number(units) * 100 + Number(decimals.padEnd(2, '0'));
}

export function AdminSettingsForm({ settings }: { settings: BusinessSettings }) {
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [loading, setLoading] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      commissionPercent: Number(form.get('commissionPercent')),
      holdDays: Number(form.get('holdDays')),
      minWithdrawal: money(String(form.get('minWithdrawal'))),
      maxWithdrawal: money(String(form.get('maxWithdrawal'))),
      maxDailyWithdrawals: Number(form.get('maxDailyWithdrawals')),
      metaVolume: money(String(form.get('metaVolume'))),
      adminWithdrawalAlert: money(String(form.get('adminWithdrawalAlert')))
    };
    if (Object.values(payload).some((value) => !Number.isFinite(value))) {
      setMessage({ type: 'error', text: 'Verifique os valores monetários.' }); return;
    }
    setLoading(true);
    const response = await fetch('/api/admin/settings', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    });
    const data = await response.json() as { error?: string; message?: string };
    setMessage({ type: response.ok ? 'success' : 'error', text: data.message ?? data.error ?? 'Falha.' });
    setLoading(false);
  }
  return <Card><CardHeader><CardTitle>Regras globais</CardTitle><CardDescription>Estas definições prevalecem sobre os valores por omissão do ambiente.</CardDescription></CardHeader>
    <CardContent><form onSubmit={submit} className="space-y-4">{message ? <Alert variant={message.type === 'error' ? 'destructive' : 'success'}>{message.text}</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2"><NumberField name="commissionPercent" label="Comissão (%)" defaultValue={settings.commissionPercent} step="0.1" />
        <NumberField name="holdDays" label="Retenção (dias)" defaultValue={settings.holdDays} />
        <NumberField name="maxDailyWithdrawals" label="Máx. saques por dia" defaultValue={settings.maxDailyWithdrawals} />
        <MoneyField name="minWithdrawal" label="Saque mínimo" cents={settings.minWithdrawal} />
        <MoneyField name="maxWithdrawal" label="Saque máximo por pedido" cents={settings.maxWithdrawal} />
        <MoneyField name="metaVolume" label="Meta de volume" cents={settings.metaVolume} />
        <MoneyField name="adminWithdrawalAlert" label="Alerta de saque elevado" cents={settings.adminWithdrawalAlert} /></div>
      <Button type="submit" loading={loading}>Guardar configurações</Button></form></CardContent></Card>;
}

function NumberField({ name, label, defaultValue, step = '1' }: { name: string; label: string; defaultValue: number; step?: string }) {
  return <div className="space-y-2"><Label htmlFor={name}>{label}</Label><Input id={name} name={name} type="number" min="0" step={step} defaultValue={defaultValue} required /></div>;
}
function MoneyField({ name, label, cents }: { name: string; label: string; cents: number }) {
  return <div className="space-y-2"><Label htmlFor={name}>{label}</Label><Input id={name} name={name} inputMode="decimal" defaultValue={(cents / 100).toFixed(2)} required /></div>;
}
