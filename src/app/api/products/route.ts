import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { createServiceClient, requireUser } from '@/lib/supabase/server';
import { productSchema } from '@/lib/validations';
import { createStripeProductBundle, setPaymentLinkActive } from '@/lib/stripe/payment-links';
import { genericError, logServerError, mutationGuard, rateLimit, rateLimitResponse } from '@/lib/security';
import { isOwnedStorageUrl } from '@/lib/storage';

export async function POST(request: NextRequest) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const { supabase, user, profile } = await requireUser();
  if (!user || !profile) return genericError('Sessão inválida.', 401);
  if (profile.status !== 'active') return genericError('Conta suspensa.', 403);
  if (!profile.charges_enabled || !profile.stripe_account_id) {
    return genericError('Ative e conclua os recebimentos Stripe antes de criar links.', 403);
  }
  const limit = await rateLimit(supabase, request, 'product-create', 20, 3600, user.id);
    if (!limit.allowed) {
      return rateLimitResponse(limit) ?? genericError('Limite de criação de links atingido. Tente mais tarde.', 429);
  }

  let bundle: Awaited<ReturnType<typeof createStripeProductBundle>> | null = null;
  try {
    const parsed = productSchema.safeParse(await request.json());
    if (!parsed.success) return genericError(parsed.error.issues[0]?.message ?? 'Dados inválidos.');
    if (!isOwnedStorageUrl(parsed.data.imageUrl, user.id, 'product-images')) {
      return genericError('A imagem do produto é inválida.');
    }
    const productId = randomUUID();
    bundle = await createStripeProductBundle({
      ...parsed.data,
      ownerId: user.id,
      productId
    });
    const service = createServiceClient();
    const { data, error } = await service.from('products').insert({
      id: productId,
      owner_id: user.id,
      name: parsed.data.name,
      description: parsed.data.description,
      amount: parsed.data.amount,
      currency: parsed.data.currency,
      image_url: parsed.data.imageUrl ?? null,
      stripe_product_id: bundle.productId,
      stripe_price_id: bundle.priceId,
      stripe_payment_link_id: bundle.paymentLinkId,
      payment_link_url: bundle.paymentLinkUrl,
      active: true
    }).select('id').single();
    if (error) throw new Error(error.message);
    return NextResponse.json({ id: data.id, paymentLinkUrl: bundle.paymentLinkUrl }, { status: 201 });
  } catch (error) {
    if (bundle) {
      try { await setPaymentLinkActive(bundle.paymentLinkId, false); } catch (cleanupError) {
        logServerError('product_create_cleanup', cleanupError);
      }
    }
    logServerError('product_create', error);
    return genericError('Não foi possível criar o produto e o link de pagamento.');
  }
}