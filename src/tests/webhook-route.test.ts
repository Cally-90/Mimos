import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  constructEvent: vi.fn(),
  createServiceClient: vi.fn(),
  sendSaleEmail: vi.fn()
}));

vi.mock('@/lib/stripe/server', () => ({
  getStripe: () => ({
    webhooks: { constructEvent: mocks.constructEvent },
    charges: { list: vi.fn().mockResolvedValue({ data: [] }) }
  })
}));
vi.mock('@/lib/supabase/server', () => ({ createServiceClient: mocks.createServiceClient }));
vi.mock('@/lib/email', () => ({
  sendSaleEmail: mocks.sendSaleEmail,
  sendWithdrawalStatusEmail: vi.fn(),
  sendAdminWithdrawalAlert: vi.fn()
}));

import { POST } from '@/app/api/webhooks/stripe/route';

function request(): NextRequest {
  return new NextRequest('http://localhost:3000/api/webhooks/stripe', {
    method: 'POST',
    headers: { 'stripe-signature': 'signature' },
    body: '{}'
  });
}

function serviceForPaidCheckout() {
  const calls = {
    recordPaidCheckout: vi.fn().mockResolvedValue({
      data: [{ sale_id: 'sale-id', owner_id: 'owner-id', amount: 10_000, platform_fee: 1_000, currency: 'eur' }],
      error: null
    })
  };
  const service = {
    rpc: calls.recordPaidCheckout,
    from: vi.fn((table: string) => {
      if (table === 'stripe_events') return { insert: vi.fn().mockResolvedValue({ error: null }) };
      if (table === 'products') return {
        select: () => ({ eq: () => ({ maybeSingle: vi.fn().mockResolvedValue({
          data: { id: 'product-id', owner_id: 'owner-id', name: 'Produto', amount: 10_000, currency: 'eur' }
        }) }) })
      };
      if (table === 'profiles') return {
        select: () => ({ eq: () => ({ single: vi.fn().mockResolvedValue({
          data: { email: 'seller@example.com', notification_sales: true }
        }) }) })
      };
      if (table === 'platform_settings') return {
        select: vi.fn().mockResolvedValue({ data: [], error: null })
      };
      throw new Error(`Unexpected table ${table}`);
    })
  };
  return { service, calls };
}

describe('POST /api/webhooks/stripe', () => {
  beforeEach(() => vi.clearAllMocks());

  it('rejeita assinaturas inválidas', async () => {
    mocks.constructEvent.mockImplementation(() => { throw new Error('bad signature'); });
    const response = await POST(request());
    expect(response.status).toBe(400);
    expect(mocks.createServiceClient).not.toHaveBeenCalled();
  });

  it('ignora eventos duplicados sem voltar a creditar', async () => {
    mocks.constructEvent.mockReturnValue({ id: 'evt_duplicate', type: 'checkout.session.completed', data: { object: {} } });
    const insert = vi.fn().mockResolvedValue({ error: { code: '23505', message: 'duplicate' } });
    mocks.createServiceClient.mockReturnValue({ from: vi.fn().mockReturnValue({ insert }) });
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ received: true, duplicate: true });
  });

  it('credita o líquido e calcula a comissão no servidor', async () => {
    mocks.constructEvent.mockReturnValue({
      id: 'evt_paid', type: 'checkout.session.completed',
      data: { object: {
        id: 'cs_123', payment_status: 'paid', amount_total: 10_000, currency: 'eur',
        payment_link: 'plink_123', payment_intent: 'pi_123',
        customer_details: { email: 'buyer@example.com' }
      } }
    });
    const { service, calls } = serviceForPaidCheckout();
    mocks.createServiceClient.mockReturnValue(service);
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(calls.recordPaidCheckout).toHaveBeenCalledWith('record_paid_checkout', expect.objectContaining({
      p_amount: 10_000,
      p_platform_fee: 1_000,
      p_currency: 'eur',
      p_session_id: 'cs_123',
      p_product_name: 'Produto',
      p_hold_days: 7
    }));
    expect(mocks.sendSaleEmail).toHaveBeenCalledOnce();
  });
});
