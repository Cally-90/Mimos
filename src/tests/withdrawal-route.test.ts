import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getBusinessSettings: vi.fn(),
  sendWithdrawalStatusEmail: vi.fn(),
  sendAdminWithdrawalAlert: vi.fn()
}));

vi.mock('@/lib/supabase/server', () => ({ requireUser: mocks.requireUser }));
vi.mock('@/lib/money', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/money')>();
  return { ...actual, getBusinessSettings: mocks.getBusinessSettings };
});
vi.mock('@/lib/email', () => ({
  sendWithdrawalStatusEmail: mocks.sendWithdrawalStatusEmail,
  sendAdminWithdrawalAlert: mocks.sendAdminWithdrawalAlert,
  sendSaleEmail: vi.fn()
}));

import { POST } from '@/app/api/withdrawals/route';

function request(): NextRequest {
  return new NextRequest('http://localhost:3000/api/withdrawals', {
    method: 'POST',
    headers: { origin: 'http://localhost:3000', host: 'localhost:3000', 'content-type': 'application/json' },
    body: JSON.stringify({ amount: 5000, currency: 'eur' })
  });
}

function setup(rpc: ReturnType<typeof vi.fn>) {
  mocks.requireUser.mockResolvedValue({
    supabase: { rpc },
    user: { id: 'user-id' },
    profile: { email: 'seller@example.com', notification_withdrawals: true }
  });
  mocks.getBusinessSettings.mockResolvedValue({
    commissionPercent: 10, holdDays: 7, minWithdrawal: 1000, maxWithdrawal: 500000,
    maxDailyWithdrawals: 3, metaVolume: 1000000, adminWithdrawalAlert: 100000
  });
}

describe('POST /api/withdrawals', () => {
  beforeEach(() => vi.clearAllMocks());

  it('recusa um saque acima do saldo disponível', async () => {
    const rpc = vi.fn()
      .mockResolvedValueOnce({ data: true, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'insufficient_balance' } });
    setup(rpc);
    const response = await POST(request());
    expect(response.status).toBe(409);
    expect((await response.json() as { error: string }).error).toMatch(/Saldo disponível insuficiente/);
  });

  it('em pedidos paralelos, apenas um pedido pendente é aceite', async () => {
    let created = false;
    const rpc = vi.fn((name: string) => {
      if (name === 'consume_rate_limit') return Promise.resolve({ data: true, error: null });
      if (name === 'create_withdrawal_request') {
        if (created) return Promise.resolve({ data: null, error: { message: 'pending_withdrawal_exists' } });
        created = true;
        return Promise.resolve({ data: { id: 'withdrawal-id' }, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    });
    setup(rpc);
    const [first, second] = await Promise.all([POST(request()), POST(request())]);
    expect([first.status, second.status].sort()).toEqual([201, 409]);
  });

  it('valida limites no servidor através da função transacional', async () => {
    const rpc = vi.fn()
      .mockResolvedValueOnce({ data: true, error: null })
      .mockResolvedValueOnce({ data: { id: 'withdrawal-id' }, error: null });
    setup(rpc);
    const response = await POST(request());
    expect(response.status).toBe(201);
    expect(rpc).toHaveBeenCalledWith('create_withdrawal_request', expect.objectContaining({
      p_amount: 5000,
      p_min: 1000,
      p_max: 500000,
      p_daily_limit: 3
    }));
  });
});
