import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ create: vi.fn().mockResolvedValue({ id: 'tr_123' }) }));

vi.mock('@/lib/stripe/server', () => ({
  getStripe: () => ({ transfers: { create: mocks.create } }),
  stripeIdempotencyKey: (scope: string, id: string) => `mimos:${scope}:${id}`
}));

import { createConnectedTransfer } from '@/lib/stripe/payment-links';

describe('idempotência das transferências', () => {
  it('usa o ID do pedido como idempotency key', async () => {
    const input = {
      amount: 5000,
      currency: 'eur',
      destination: 'acct_123',
      withdrawalId: '3d5f74b2-01e4-4b2f-9f1d-32f6f86cb2af'
    };
    await createConnectedTransfer(input);
    await createConnectedTransfer(input);
    expect(mocks.create).toHaveBeenCalledTimes(2);
    for (const call of mocks.create.mock.calls) {
      expect(call[1]).toEqual({ idempotencyKey: `mimos:withdrawal-transfer:${input.withdrawalId}` });
    }
  });
});
