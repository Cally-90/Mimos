import Stripe from 'stripe';
import { getServerEnv } from '@/lib/env';

let stripeClient: Stripe | null = null;

export function getStripe(): Stripe {
  if (!stripeClient) {
    stripeClient = new Stripe(getServerEnv().stripeSecretKey, {
      typescript: true,
      maxNetworkRetries: 2,
      appInfo: { name: 'Mimos', version: '1.0.0' }
    });
  }
  return stripeClient;
}

export function stripeIdempotencyKey(scope: string, id: string): string {
  return `mimos:${scope}:${id}`;
}