'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, X } from 'lucide-react';
import { Alert, Badge, Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatCurrency, formatDate } from '@/lib/utils';

export interface AdminWithdrawal {
  id: string;
  amount: number;
  currency: string;
  status: string;
  reason: string | null;
  stripe_transfer_id: string | null;
  created_at: string;
  reviewed_at: string | null;
  customer: { email: string; full_name: string; store_name: string | null; stripe_account_id: string | null; payouts_enabled: boolean; status: string } | null;
}

export function WithdrawalReview({ withdrawals }: { withdrawals: AdminWithdrawal[] }) {
  const router = useRouter();
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  async function review(withdrawal: AdminWithdrawal, action: 'approve' | 'reject') {
    const confirmation = window.prompt(`Para ${action === 'approve' ? 'APROVAR E TRANSFERIR' : 'REJEITAR'} ${formatCurrency(withdrawal.amount, withdrawal.currency)}, escreva CONFIRMAR.`);
    if (confirmation !== 'CONFIRMAR') return;
    let reason = '';
    if (action === 'reject') {
      reason = window.prompt('Motivo da rejeição (obrigatório):')?.trim() ?? '';
      if (reason.length < 3) { setMessage({ type: 'error', text: 'Indique um motivo com pelo menos 3 caracteres.' }); return; }
    }
    setLoadingId(withdrawal.id);
    setMessage(null);
    const response = await fetch('/api/admin/withdrawals/review', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: withdrawal.id, action, reason, confirmation })
    });
    const data = await response.json() as { error?: string; message?: string };
    if (!response.ok) setMessage({ type: 'error', text: data.error ?? 'Falha ao processar.' });
    else { setMessage({ type: 'success', text: data.message ?? 'Pedido processado.' }); router.refresh(); }
    setLoadingId(null);
  }

  return <div className="space-y-4"><div><h1 className="text-2xl font-bold sm:text-3xl">Fila de saques</h1><p className="mt-1 text-sm text-muted-foreground">A aprovação cria uma transferência Stripe com chave idempotente igual ao ID do pedido.</p></div>
    {message ? <Alert variant={message.type === 'error' ? 'destructive' : 'success'}>{message.text}</Alert> : null}
    {withdrawals.length === 0 ? <Card><CardContent className="py-12 text-center text-sm text-muted-foreground">Não há pedidos nesta fila.</CardContent></Card> :
      <div className="space-y-3">{withdrawals.map((withdrawal) => <Card key={withdrawal.id}><CardContent className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center">
        <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{withdrawal.customer?.store_name || withdrawal.customer?.full_name || 'Cliente'}</p><Badge variant={withdrawal.status === 'pending' ? 'warning' : withdrawal.status === 'paid' ? 'success' : 'secondary'}>{withdrawal.status}</Badge></div>
          <p className="mt-1 text-sm text-muted-foreground">{withdrawal.customer?.email} · {formatDate(withdrawal.created_at)}</p>
          <p className="mt-1 text-xs text-muted-foreground">Payouts: {withdrawal.customer?.payouts_enabled ? 'ativos' : 'inativos'} · Conta: {withdrawal.customer?.status}</p>
          {withdrawal.reason ? <p className="mt-1 text-xs">Motivo: {withdrawal.reason}</p> : null}
          {withdrawal.stripe_transfer_id ? <p className="mt-1 break-all font-mono text-xs text-muted-foreground">{withdrawal.stripe_transfer_id}</p> : null}</div>
        <div className="flex flex-wrap items-center gap-3"><span className="text-xl font-bold">{formatCurrency(withdrawal.amount, withdrawal.currency)}</span>
          {withdrawal.status === 'pending' || withdrawal.status === 'approved' ? <>
            <Button size="sm" loading={loadingId === withdrawal.id} onClick={() => review(withdrawal, 'approve')}>
              <Check className="h-4 w-4" />{withdrawal.status === 'approved' ? 'Concluir transferência' : 'Aprovar'}
            </Button>
            {withdrawal.status === 'pending' ? <Button size="sm" variant="destructive" disabled={loadingId === withdrawal.id} onClick={() => review(withdrawal, 'reject')}><X className="h-4 w-4" />Rejeitar</Button> : null}
          </> : null}</div>
      </CardContent></Card>)}</div>}
  </div>;
}
