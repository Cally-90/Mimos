import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  createServiceClient: vi.fn(),
  createExpressAccount: vi.fn(),
  createAccountOnboardingLink: vi.fn()
}));

vi.mock('@/lib/supabase/server', () => ({
  requireUser: mocks.requireUser,
  createServiceClient: mocks.createServiceClient
}));
vi.mock('@/lib/stripe/payment-links', () => ({
  createExpressAccount: mocks.createExpressAccount,
  createAccountOnboardingLink: mocks.createAccountOnboardingLink
}));

import { POST } from '@/app/api/stripe/connect/route';

function request(body: unknown): NextRequest {
  return new NextRequest('http://localhost:3000/api/stripe/connect', {
    method: 'POST',
    headers: {
      origin: 'http://localhost:3000',
      host: 'localhost:3000',
      'content-type': 'application/json'
    },
    body: JSON.stringify(body)
  });
}

function setup(stripeAccountId: string | null) {
  const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
  mocks.requireUser.mockResolvedValue({
    supabase: { rpc },
    user: { id: 'user-id', email: 'seller@example.com' },
    profile: {
      email: 'seller@example.com',
      country: 'PT',
      status: 'active',
      stripe_account_id: stripeAccountId
    }
  });
  return rpc;
}

describe('POST /api/stripe/connect', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createExpressAccount.mockResolvedValue({ id: 'acct_server_created' });
    mocks.createAccountOnboardingLink.mockResolvedValue('https://connect.stripe.com/setup');
  });

  it('ignora qualquer acct_ enviado pelo browser e usa a conta criada no servidor', async () => {
    setup(null);
    const link = vi.fn().mockResolvedValue({ error: null });
    mocks.createServiceClient.mockReturnValue({ rpc: link });

    const response = await POST(request({ accountId: 'acct_attacker', stripe_account_id: 'acct_attacker' }));

    expect(response.status).toBe(200);
    expect(mocks.createExpressAccount).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-id' }));
    expect(link).toHaveBeenCalledWith('link_stripe_account_for_user', {
      p_user_id: 'user-id',
      p_account_id: 'acct_server_created'
    });
    expect(mocks.createAccountOnboardingLink).toHaveBeenCalledWith('acct_server_created');
  });

  it('reutiliza apenas a conta já persistida no perfil autenticado', async () => {
    setup('acct_persisted');
    mocks.createServiceClient.mockReturnValue({ rpc: vi.fn() });

    const response = await POST(request({ accountId: 'acct_attacker' }));

    expect(response.status).toBe(200);
    expect(mocks.createExpressAccount).not.toHaveBeenCalled();
    expect(mocks.createAccountOnboardingLink).toHaveBeenCalledWith('acct_persisted');
  });
});
