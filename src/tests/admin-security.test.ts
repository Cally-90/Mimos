import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  createConnectedTransfer: vi.fn(),
  sendWithdrawalStatusEmail: vi.fn()
}));

vi.mock('@/lib/supabase/server', () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock('@/lib/stripe/payment-links', () => ({
  createConnectedTransfer: mocks.createConnectedTransfer
}));
vi.mock('@/lib/email', () => ({
  sendWithdrawalStatusEmail: mocks.sendWithdrawalStatusEmail,
  sendSaleEmail: vi.fn(),
  sendAdminWithdrawalAlert: vi.fn()
}));

import { POST } from '@/app/api/admin/withdrawals/review/route';

function request(): NextRequest {
  return new NextRequest('http://localhost:3000/api/admin/withdrawals/review', {
    method: 'POST',
    headers: { origin: 'http://localhost:3000', host: 'localhost:3000', 'content-type': 'application/json' },
    body: JSON.stringify({ id: '3d5f74b2-01e4-4b2f-9f1d-32f6f86cb2af', action: 'approve', reason: '', confirmation: 'CONFIRMAR' })
  });
}

describe('segurança e idempotência da revisão de saques', () => {
  beforeEach(() => vi.clearAllMocks());

  it('um utilizador comum não consegue aprovar saques', async () => {
    mocks.requireAdmin.mockResolvedValue({ supabase: {}, user: { id: 'user' }, isAdmin: false });
    const response = await POST(request());
    expect(response.status).toBe(403);
    expect(mocks.createConnectedTransfer).not.toHaveBeenCalled();
  });

  it('uma aprovação repetida não cria segunda transferência', async () => {
    const state = { status: 'pending', transferId: null as string | null };
    const withdrawal = {
      id: '3d5f74b2-01e4-4b2f-9f1d-32f6f86cb2af', user_id: 'client-id', amount: 5000, currency: 'eur'
    };
    const supabase = {
      rpc: vi.fn((name: string) => {
        if (name === 'consume_rate_limit') return Promise.resolve({ data: true, error: null });
        if (name === 'complete_withdrawal_paid') {
          if (state.status === 'paid') return Promise.resolve({ data: null, error: { message: 'not_pending' } });
          state.status = 'paid';
          state.transferId = 'tr_same';
          return Promise.resolve({ data: { ...withdrawal, status: 'paid' }, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      }),
      from: vi.fn((table: string) => {
        if (table === 'withdrawal_requests') return {
          select: () => ({ eq: () => ({ single: vi.fn().mockResolvedValue({ data: { ...withdrawal, status: state.status } }) }) })
        };
        if (table === 'profiles') return {
          select: () => ({ eq: () => ({ single: vi.fn().mockResolvedValue({
            data: {
              email: 'client@example.com', stripe_account_id: 'acct_123', payouts_enabled: true,
              notification_withdrawals: false, status: 'active'
            }
          }) }) })
        };
        throw new Error(`Unexpected table ${table}`);
      })
    };
    mocks.requireAdmin.mockResolvedValue({ supabase, user: { id: 'admin-id' }, isAdmin: true });
    mocks.createConnectedTransfer.mockResolvedValue({ id: 'tr_same' });

    const first = await POST(request());
    const second = await POST(request());
    expect(first.status).toBe(200);
    expect(second.status).toBe(409);
    expect(mocks.createConnectedTransfer).toHaveBeenCalledTimes(1);
    expect(state.transferId).toBe('tr_same');
  });
});
