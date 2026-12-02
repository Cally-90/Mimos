import { randomUUID } from 'node:crypto';
import type Stripe from 'stripe';
import { absoluteUrl } from '@/lib/utils';
import { getStripe, stripeIdempotencyKey } from '@/lib/stripe/server';

export interface PaymentProductInput {
  name: string;
  description: string;
  amount: number;
  currency: string;
  imageUrl?: string | null;
  ownerId: string;
  productId?: string;
}

export interface StripeProductBundle {
  productId: string;
  priceId: string;
  paymentLinkId: string;
  paymentLinkUrl: string;
}

export async function createStripeProductBundle(input: PaymentProductInput): Promise<StripeProductBundle> {
  const stripe = getStripe();
  const operationId = randomUUID();
  const product = await stripe.products.create({
    name: input.name,
    description: input.description || undefined,
    images: input.imageUrl ? [input.imageUrl] : undefined,
    metadata: { owner_id: input.ownerId, ...(input.productId ? { product_id: input.productId } : {}) }
  }, { idempotencyKey: stripeIdempotencyKey('product-create', operationId) });

  const price = await stripe.prices.create({
    product: product.id,
    unit_amount: input.amount,
    currency: input.currency,
    metadata: { owner_id: input.ownerId }
  }, { idempotencyKey: stripeIdempotencyKey('price-create', operationId) });

  const paymentLink = await stripe.paymentLinks.create({
    line_items: [{ price: price.id, quantity: 1 }],
    metadata: {
      owner_id: input.ownerId,
      ...(input.productId ? { product_id: input.productId } : {})
    },
    payment_intent_data: {
      metadata: {
        owner_id: input.ownerId,
        ...(input.productId ? { product_id: input.productId } : {})
      }
    },
    after_completion: {
      type: 'redirect',
      redirect: { url: absoluteUrl('/pagamento/sucesso?session_id={CHECKOUT_SESSION_ID}') }
    }
  }, { idempotencyKey: stripeIdempotencyKey('link-create', operationId) });

  if (!paymentLink.url) throw new Error('stripe_payment_link_without_url');
  return {
    productId: product.id,
    priceId: price.id,
    paymentLinkId: paymentLink.id,
    paymentLinkUrl: paymentLink.url
  };
}

export async function createReplacementPriceAndLink(input: {
  stripeProductId: string;
  ownerId: string;
  productId: string;
  amount: number;
  currency: string;
}): Promise<{ priceId: string; paymentLinkId: string; paymentLinkUrl: string }> {
  const stripe = getStripe();
  const operationId = randomUUID();
  const price = await stripe.prices.create({
    product: input.stripeProductId,
    unit_amount: input.amount,
    currency: input.currency,
    metadata: { owner_id: input.ownerId, product_id: input.productId }
  }, { idempotencyKey: stripeIdempotencyKey('price-replace', operationId) });

  const link = await stripe.paymentLinks.create({
    line_items: [{ price: price.id, quantity: 1 }],
    metadata: { owner_id: input.ownerId, product_id: input.productId },
    payment_intent_data: { metadata: { owner_id: input.ownerId, product_id: input.productId } },
    after_completion: {
      type: 'redirect',
      redirect: { url: absoluteUrl('/pagamento/sucesso?session_id={CHECKOUT_SESSION_ID}') }
    }
  }, { idempotencyKey: stripeIdempotencyKey('link-replace', operationId) });

  if (!link.url) throw new Error('stripe_payment_link_without_url');
  return { priceId: price.id, paymentLinkId: link.id, paymentLinkUrl: link.url };
}

export async function setPaymentLinkActive(paymentLinkId: string, active: boolean): Promise<void> {
  await getStripe().paymentLinks.update(paymentLinkId, { active }, {
    idempotencyKey: stripeIdempotencyKey(`link-${active ? 'activate' : 'deactivate'}`, `${paymentLinkId}:${randomUUID()}`)
  });
}

export async function updateStripeProduct(input: {
  stripeProductId: string;
  name: string;
  description: string;
  imageUrl?: string | null;
}): Promise<Stripe.Product> {
  return getStripe().products.update(input.stripeProductId, {
    name: input.name,
    description: input.description || undefined,
    images: input.imageUrl ? [input.imageUrl] : []
  }, {
    idempotencyKey: stripeIdempotencyKey('product-update', `${input.stripeProductId}:${randomUUID()}`)
  });
}

export async function createConnectedTransfer(input: {
  amount: number;
  currency: string;
  destination: string;
  withdrawalId: string;
}): Promise<Stripe.Transfer> {
  return getStripe().transfers.create({
    amount: input.amount,
    currency: input.currency,
    destination: input.destination,
    metadata: { withdrawal_id: input.withdrawalId },
    description: `Levantamento Mimos ${input.withdrawalId}`
  }, {
    idempotencyKey: stripeIdempotencyKey('withdrawal-transfer', input.withdrawalId)
  });
}

export async function createExpressAccount(input: {
  email: string;
  country?: string;
  userId: string;
}): Promise<Stripe.Account> {
  return getStripe().accounts.create({
    type: 'express',
    email: input.email,
    country: input.country?.length === 2 ? input.country.toUpperCase() : undefined,
    capabilities: {
      card_payments: { requested: true },
      transfers: { requested: true }
    },
    business_type: 'individual',
    metadata: { user_id: input.userId }
  }, {
    idempotencyKey: stripeIdempotencyKey('connect-account', input.userId)
  });
}

export async function createAccountOnboardingLink(accountId: string): Promise<string> {
  const link = await getStripe().accountLinks.create({
    account: accountId,
    type: 'account_onboarding',
    refresh_url: absoluteUrl('/dashboard/settings?stripe=refresh'),
    return_url: absoluteUrl('/dashboard/settings?stripe=return')
  }, {
    idempotencyKey: stripeIdempotencyKey('connect-onboarding-link', randomUUID())
  });
  return link.url;
}

export async function retrieveAccount(accountId: string): Promise<Stripe.Account> {
  return getStripe().accounts.retrieve(accountId);
}
export async function deactivateStripeProduct(stripeProductId: string): Promise<void> {
  await getStripe().products.update(stripeProductId, { active: false }, {
    idempotencyKey: stripeIdempotencyKey('product-deactivate', stripeProductId)
  });
}
