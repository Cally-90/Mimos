import { NextResponse, type NextRequest } from 'next/server';
import type Stripe from 'stripe';
import { getStripe } from '@/lib/stripe/server';
import { requireWebhookSecret } from '@/lib/env';
import { createServiceClient } from '@/lib/supabase/server';
import { calculatePlatformFee, getBusinessSettings } from '@/lib/money';
import { sendSaleEmail } from '@/lib/email';
import { logServerError } from '@/lib/security';

type ServiceClient = ReturnType<typeof createServiceClient>;

async function findProductByLink(supabase: ServiceClient, paymentLinkId: string | null) {
  if (!paymentLinkId) return null;
  const { data } = await supabase
    .from('products')
    .select('id, owner_id, name, amount, currency')
    .eq('stripe_payment_link_id', paymentLinkId)
    .maybeSingle();
  return data;
}

async function creditPaidCheckout(supabase: ServiceClient, session: Stripe.Checkout.Session) {
  if (session.payment_status !== 'paid' || !session.amount_total) return;
  const paymentLinkId = typeof session.payment_link === 'string' ? session.payment_link : session.payment_link?.id ?? null;
  const product = await findProductByLink(supabase, paymentLinkId);
  if (!product) throw new Error(`product_not_found_for_link:${paymentLinkId ?? 'none'}`);

  const currency = (session.currency ?? product.currency).toLowerCase();
  const settings = await getBusinessSettings(supabase);
  const platformFee = calculatePlatformFee(session.amount_total, settings.commissionPercent);

  const paymentIntentId = typeof session.payment_intent === 'string'
    ? session.payment_intent : session.payment_intent?.id ?? null;
  const { data, error: saleError } = await supabase.rpc('record_paid_checkout', {
    p_product_id: product.id,
    p_owner_id: product.owner_id,
    p_session_id: session.id,
    p_payment_intent_id: paymentIntentId,
    p_amount: session.amount_total,
    p_platform_fee: platformFee,
    p_currency: currency,
    p_customer_email: session.customer_details?.email ?? session.customer_email ?? null,
    p_product_name: product.name,
    p_hold_days: settings.holdDays
  });
  const sale = data?.[0] as { sale_id: string; owner_id: string; amount: number; platform_fee: number; currency: string } | undefined;
  if (saleError || !sale) throw new Error(`sale_upsert:${saleError?.message ?? 'unknown'}`);

  // Reconcilia reembolsos cujo webhook tenha chegado antes do checkout.session.completed.
  if (paymentIntentId) {
    const charges = await getStripe().charges.list({ payment_intent: paymentIntentId, limit: 1 });
    const charge = charges.data[0];
    if (charge && charge.amount_refunded > 0) await processRefund(supabase, charge);
  }

  const { data: owner } = await supabase
    .from('profiles')
    .select('email, notification_sales')
    .eq('id', sale.owner_id)
    .single();
  if (owner?.email && owner.notification_sales) {
    await sendSaleEmail({
      to: owner.email,
      productName: product.name,
      grossAmount: sale.amount,
      netAmount: sale.amount - sale.platform_fee,
      currency: sale.currency,
      saleId: sale.sale_id
    });
  }
}

async function markExpiredCheckout(supabase: ServiceClient, session: Stripe.Checkout.Session) {
  const paymentLinkId = typeof session.payment_link === 'string' ? session.payment_link : session.payment_link?.id ?? null;
  const product = await findProductByLink(supabase, paymentLinkId);
  if (!product) return;
  await supabase.from('sales').upsert({
    product_id: product.id,
    owner_id: product.owner_id,
    stripe_session_id: session.id,
    stripe_payment_intent_id: null,
    amount: session.amount_total ?? product.amount,
    platform_fee: 0,
    currency: (session.currency ?? product.currency).toLowerCase(),
    customer_email: session.customer_details?.email ?? session.customer_email ?? null,
    product_name: product.name,
    status: 'expired'
  }, { onConflict: 'stripe_session_id', ignoreDuplicates: true });
}

async function markFailedPayment(supabase: ServiceClient, intent: Stripe.PaymentIntent) {
  const productId = intent.metadata.product_id;
  if (!productId) return;
  const { data: product } = await supabase
    .from('products').select('id, owner_id, name, amount, currency').eq('id', productId).maybeSingle();
  if (!product) return;

  let sessionId = `pi:${intent.id}`;
  try {
    const sessions = await getStripe().checkout.sessions.list({ payment_intent: intent.id, limit: 1 });
    if (sessions.data[0]) sessionId = sessions.data[0].id;
  } catch (error) {
    logServerError('webhook_failed_session_lookup', error);
  }

  await supabase.from('sales').upsert({
    product_id: product.id,
    owner_id: product.owner_id,
    stripe_session_id: sessionId,
    product_name: product.name,
    stripe_payment_intent_id: intent.id,
    amount: intent.amount,
    platform_fee: 0,
    currency: intent.currency.toLowerCase(),
    customer_email: intent.receipt_email,
    status: 'failed'
  }, { onConflict: 'stripe_session_id', ignoreDuplicates: true });
}

async function processRefund(supabase: ServiceClient, charge: Stripe.Charge) {
  const paymentIntentId = typeof charge.payment_intent === 'string'
    ? charge.payment_intent : charge.payment_intent?.id;
  if (!paymentIntentId) return;
  const { data: sale } = await supabase
    .from('sales').select('id').eq('stripe_payment_intent_id', paymentIntentId).maybeSingle();
  if (!sale) throw new Error(`sale_not_found_for_refund:${paymentIntentId}`);
  const { error } = await supabase.rpc('process_sale_refund', {
    p_sale_id: sale.id,
    p_charge_id: charge.id,
    p_total_refunded: charge.amount_refunded
  });
  if (error) throw new Error(`refund_rpc:${error.message}`);
}

async function syncAccount(supabase: ServiceClient, account: Stripe.Account) {
  const status = account.charges_enabled && account.payouts_enabled
    ? 'active' : account.details_submitted ? 'restricted' : 'pending';
  const { error } = await supabase.from('profiles').update({
    stripe_status: status,
    charges_enabled: account.charges_enabled ?? false,
    payouts_enabled: account.payouts_enabled ?? false
  }).eq('stripe_account_id', account.id);
  if (error) throw new Error(`account_sync:${error.message}`);
}

async function handleEvent(supabase: ServiceClient, event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      await creditPaidCheckout(supabase, event.data.object as Stripe.Checkout.Session);
      break;
    case 'checkout.session.expired':
      await markExpiredCheckout(supabase, event.data.object as Stripe.Checkout.Session);
      break;
    case 'charge.refunded':
      await processRefund(supabase, event.data.object as Stripe.Charge);
      break;
    case 'account.updated':
      await syncAccount(supabase, event.data.object as Stripe.Account);
      break;
    case 'payment_intent.payment_failed':
      await markFailedPayment(supabase, event.data.object as Stripe.PaymentIntent);
      break;
    default:
      break;
  }
}

export async function POST(request: NextRequest) {
  const signature = request.headers.get('stripe-signature');
  if (!signature) return NextResponse.json({ error: 'Assinatura em falta.' }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(
      await request.text(),
      signature,
      requireWebhookSecret()
    );
  } catch (error) {
    logServerError('stripe_webhook_signature', error);
    return NextResponse.json({ error: 'Assinatura inválida.' }, { status: 400 });
  }

  const supabase = createServiceClient();
  const { error: insertError } = await supabase.from('stripe_events').insert({ id: event.id, type: event.type });
  if (insertError) {
    if (insertError.code === '23505') return NextResponse.json({ received: true, duplicate: true });
    logServerError('stripe_event_insert', insertError);
    return NextResponse.json({ error: 'Erro interno.' }, { status: 500 });
  }

  try {
    await handleEvent(supabase, event);
    return NextResponse.json({ received: true });
  } catch (error) {
    await supabase.from('stripe_events').delete().eq('id', event.id);
    logServerError(`stripe_webhook_${event.type}`, error);
    return NextResponse.json({ error: 'Erro ao processar evento.' }, { status: 500 });
  }
}