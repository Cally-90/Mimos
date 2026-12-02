import Stripe from 'stripe';
import { getServerEnv } from '@/lib/env';

let stripeClient: Stripe | null = null;

/**
 * Cliente Stripe preguiçoso: o build e as páginas públicas não devem falhar
 * quando as chaves ainda não estão configuradas. Só as rotas que movem dinheiro
 * chamam esta função e, nesse caso, a ausência da chave é um erro de configuração.
 */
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

/** Indica se a integração Stripe está configurada, sem expor chaves ao browser. */
export function isStripeConfigured(): boolean {
  try {
    getServerEnv();
    return true;
  } catch {
    return false;
  }
}

export function stripeIdempotencyKey(scope: string, id: string): string {
  return `mimos:${scope}:${id}`;
}
