import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  createServiceClient: vi.fn(),
  createBundle: vi.fn(),
  setPaymentLinkActive: vi.fn()
}));

vi.mock('@/lib/supabase/server', () => ({
  requireUser: mocks.requireUser,
  createServiceClient: mocks.createServiceClient
}));
vi.mock('@/lib/stripe/payment-links', () => ({
  createStripeProductBundle: mocks.createBundle,
  setPaymentLinkActive: mocks.setPaymentLinkActive,
  updateStripeProduct: vi.fn(),
  createReplacementPriceAndLink: vi.fn(),
  deactivateStripeProduct: vi.fn()
}));

import { POST } from '@/app/api/products/route';

function request(body: unknown): NextRequest {
  return new NextRequest('http://localhost:3000/api/products', {
    method: 'POST',
    headers: { origin: 'http://localhost:3000', host: 'localhost:3000', 'content-type': 'application/json' },
    body: JSON.stringify(body)
  });
}

const validProduct = {
  name: 'Produto real',
  description: 'Descrição',
  amount: 2500,
  currency: 'eur',
  imageUrl: null
};

function context(overrides?: { charges?: boolean; userId?: string | null }) {
  const single = vi.fn().mockResolvedValue({ data: { id: 'product-id' }, error: null });
  const select = vi.fn().mockReturnValue({ single });
  const insert = vi.fn().mockReturnValue({ select });
  const supabase = {
    rpc: vi.fn().mockResolvedValue({ data: true, error: null }),
    from: vi.fn().mockReturnValue({ insert })
  };
  mocks.createServiceClient.mockReturnValue({ from: supabase.from });
  mocks.requireUser.mockResolvedValue({
    supabase,
    user: overrides?.userId === null ? null : { id: 'user-id' },
    profile: {
      status: 'active',
      charges_enabled: overrides?.charges ?? true,
      stripe_account_id: 'acct_123'
    }
  });
  return { supabase, insert };
}

describe('POST /api/products', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createBundle.mockResolvedValue({
      productId: 'prod_123', priceId: 'price_123', paymentLinkId: 'plink_123', paymentLinkUrl: 'https://buy.stripe.com/test'
    });
  });

  it('exige autenticação', async () => {
    context({ userId: null });
    const response = await POST(request(validProduct));
    expect(response.status).toBe(401);
    expect(mocks.createBundle).not.toHaveBeenCalled();
  });

  it('bloqueia criação enquanto charges_enabled=false', async () => {
    context({ charges: false });
    const response = await POST(request(validProduct));
    expect(response.status).toBe(403);
    expect(mocks.createBundle).not.toHaveBeenCalled();
  });

  it('rejeita valores que não sejam cêntimos inteiros', async () => {
    context();
    const response = await POST(request({ ...validProduct, amount: 19.99 }));
    expect(response.status).toBe(400);
    expect(mocks.createBundle).not.toHaveBeenCalled();
  });

  it('rejeita imagens fora do bucket/pasta do utilizador', async () => {
    context();
    const response = await POST(request({
      ...validProduct,
      imageUrl: 'https://evil.example.com/storage/v1/object/public/product-images/user-id/x.png'
    }));
    expect(response.status).toBe(400);
    expect(mocks.createBundle).not.toHaveBeenCalled();
  });

  it('cria Product, Price e Payment Link e persiste os identificadores', async () => {
    const { insert } = context();
    const response = await POST(request(validProduct));
    expect(response.status).toBe(201);
    expect(mocks.createBundle).toHaveBeenCalledWith(expect.objectContaining({
      amount: 2500,
      currency: 'eur',
      ownerId: 'user-id'
    }));
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({
      owner_id: 'user-id',
      amount: 2500,
      stripe_product_id: 'prod_123',
      stripe_price_id: 'price_123',
      stripe_payment_link_id: 'plink_123',
      payment_link_url: 'https://buy.stripe.com/test'
    }));
    const body = await response.json() as { paymentLinkUrl: string };
    expect(body.paymentLinkUrl).toBe('https://buy.stripe.com/test');
  });
});
