'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Clock, Wallet } from 'lucide-react';
import { Alert, Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, Label } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { formatCurrency, formatDate } from '@/lib/utils';

export interface WithdrawalRow {
  id: string;
  amount: number;
  currency: string;
  status: string;
  reason: string | null;
  stripe_transfer_id: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface WalletRow {
  currency: string;
  available: number;
  held: number;
  pending_withdrawals: number;
}

const statusMap: Record<string, { label: string; variant: 'success' | 'warning' | 'destructive' | 'secondary' }> = {
  pending: { label: 'Pendente', variant: 'warning' },
  approved: { label: 'Aprovado', variant: 'success' },
  paid: { label: 'Pago', variant: 'success' },
  rejected: { label: 'Rejeitado', variant: 'destructive' },
  failed: { label: 'Falhou', variant: 'destructive' },
  cancelled: { label: 'Cancelado', variant: 'secondary' }
};

function parseAmount(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [units, decimals = ''] = normalized.split('.');
  return Number(units) * 100 + Number(decimals.padEnd(2, '0'));
}

export function WithdrawalManager({
  wallets, withdrawals, payoutsEnabled, minWithdrawal, maxWithdrawal
}: {
  wallets: WalletRow[];
  withdrawals: WithdrawalRow[];
  payoutsEnabled: boolean;
  minWithdrawal: number;
  maxWithdrawal: number;
}) {
  const router = useRouter();
  const currencies = wallets.length ? wallets.map((wallet) => wallet.currency) : ['eur'];
  const [currency, setCurrency] = useState(currencies[0]);
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const wallet = wallets.find((item) => item.currency === currency) ?? { currency, available: 0, held: 0, pending_withdrawals: 0 };

  async function submit(event: FormEvent) {
    event.preventDefault();
    const cents = parseAmount(amount);
    if (cents === null || cents <= 0) {
      setMessage({ type: 'error', text: 'Indique um valor válido com no máximo duas casas decimais.' });
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
      const response = await fetch('/api/withdrawals', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: cents, currency })
      });
      const data = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(data.error);
      setAmount('');
      setMessage({ type: 'success', text: data.message ?? 'Pedido criado.' });
      router.refresh();
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : 'Erro inesperado.' });
    } finally {
      setLoading(false);
    }
  }

  async function cancel(id: string) {
    if (!window.confirm('Cancelar este pedido? O valor volta ao saldo disponível.')) return;
    const response = await fetch(`/api/withdrawals/${id}/cancel`, { method: 'POST' });
    const data = await response.json() as { error?: string; message?: string };
    if (!response.ok) setMessage({ type: 'error', text: data.error ?? 'Falha ao cancelar.' });
    else { setMessage({ type: 'success', text: data.message ?? 'Pedido cancelado.' }); router.refresh(); }
  }

  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-bold sm:text-3xl">Saques</h1>
        <p className="mt-1 text-sm text-muted-foreground">Transfira o saldo disponível para a sua conta Stripe Connect.</p></div>
      {!payoutsEnabled ? <Alert>Conclua o onboarding Stripe para ativar levantamentos. <a href="/dashboard/settings" className="font-medium underline">Completar dados</a>.</Alert> : null}
      {message ? <Alert variant={message.type === 'error' ? 'destructive' : 'success'}>{message.text}</Alert> : null}

      <div className="grid gap-4 md:grid-cols-3">
        <BalanceCard title="Disponível" value={formatCurrency(wallet.available, currency)} icon={Wallet} detail="Pronto a levantar" />
        <BalanceCard title="Em retenção" value={formatCurrency(wallet.held, currency)} icon={Clock} detail="Vendas ainda no período de retenção" />
        <BalanceCard title="Pendente de saque" value={formatCurrency(wallet.pending_withdrawals, currency)} icon={AlertCircle} detail="A aguardar revisão" />
      </div>

      <Card>
        <CardHeader><CardTitle>Pedir saque</CardTitle>
          <CardDescription>Mínimo {formatCurrency(minWithdrawal, currency)} · máximo {formatCurrency(maxWithdrawal, currency)} por pedido.</CardDescription></CardHeader>
        <CardContent>
          <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-2"><Label htmlFor="withdrawal-amount">Valor</Label>
              <Input id="withdrawal-amount" inputMode="decimal" required placeholder="50,00" value={amount}
                onChange={(event) => setAmount(event.target.value)} disabled={!payoutsEnabled} /></div>
            <div className="space-y-2"><Label htmlFor="withdrawal-currency">Moeda</Label>
              <Select id="withdrawal-currency" value={currency} onChange={(event) => setCurrency(event.target.value)} disabled={!payoutsEnabled}>
                {currencies.map((item) => <option key={item} value={item}>{item.toUpperCase()}</option>)}
              </Select></div>
            <Button type="submit" loading={loading} disabled={!payoutsEnabled || wallet.available <= 0}>Solicitar saque</Button>
          </form>
          <p className="mt-3 text-xs text-muted-foreground">Só pode existir um pedido pendente. O valor fica retido no ledger até à decisão; se rejeitado, volta ao disponível.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Histórico de saques</CardTitle></CardHeader>
        <CardContent>
          {withdrawals.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">Ainda não fez nenhum pedido de saque.</p> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-sm">
              <thead><tr className="border-b text-left text-muted-foreground"><th className="pb-3">Data</th><th className="pb-3">Valor</th><th className="pb-3">Estado</th><th className="pb-3">Motivo / transferência</th><th className="pb-3 text-right">Ação</th></tr></thead>
              <tbody>{withdrawals.map((withdrawal) => {
                const status = statusMap[withdrawal.status] ?? { label: withdrawal.status, variant: 'secondary' as const };
                return <tr key={withdrawal.id} className="border-b last:border-0">
                  <td className="py-3">{formatDate(withdrawal.created_at)}</td>
                  <td className="py-3 font-medium">{formatCurrency(withdrawal.amount, withdrawal.currency)}</td>
                  <td className="py-3"><Badge variant={status.variant}>{status.label}</Badge></td>
                  <td className="max-w-xs truncate py-3 text-xs text-muted-foreground">{withdrawal.reason ?? withdrawal.stripe_transfer_id ?? '—'}</td>
                  <td className="py-3 text-right">{withdrawal.status === 'pending' ? <Button variant="ghost" size="sm" onClick={() => cancel(withdrawal.id)}>Cancelar</Button> : null}</td>
                </tr>;
              })}</tbody>
            </table></div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function BalanceCard({ title, value, detail, icon: Icon }: { title: string; value: string; detail: string; icon: typeof Wallet }) {
  return <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm text-muted-foreground">{title}</CardTitle><Icon className="h-4 w-4 text-muted-foreground" /></CardHeader>
    <CardContent><div className="text-2xl font-bold">{value}</div><p className="mt-1 text-xs text-muted-foreground">{detail}</p></CardContent></Card>;
}
