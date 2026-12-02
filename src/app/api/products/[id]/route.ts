import { NextResponse, type NextRequest } from 'next/server';
import { createServiceClient, requireUser } from '@/lib/supabase/server';
import { productSchema } from '@/lib/validations';
import {
  createReplacementPriceAndLink,
  deactivateStripeProduct,
  setPaymentLinkActive,
  updateStripeProduct
} from '@/lib/stripe/payment-links';
import { genericError, logServerError, mutationGuard, rateLimit, rateLimitResponse } from '@/lib/security';
import { isOwnedStorageUrl } from '@/lib/storage';

type Context = { params: { id: string } };

export async function PATCH(request: NextRequest, { params }: Context) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const { supabase, user, profile } = await requireUser();
  if (!user || !profile) return genericError('Sessão inválida.', 401);
  if (profile.status !== 'active') return genericError('Conta suspensa.', 403);

  const parsed = productSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return genericError(parsed.error.issues[0]?.message ?? 'Dados inválidos.');
  if (!isOwnedStorageUrl(parsed.data.imageUrl, user.id, 'product-images')) {
    return genericError('A imagem do produto é inválida.');
  }

  const { data: product, error: findError } = await supabase
    .from('products').select('*').eq('id', params.id).eq('owner_id', user.id).single();
  if (findError || !product) return genericError('Produto não encontrado.', 404);

  let newLinkId: string | null = null;
  try {
    await updateStripeProduct({
      stripeProductId: product.stripe_product_id,
      name: parsed.data.name,
      description: parsed.data.description,
      imageUrl: parsed.data.imageUrl
    });

    const priceChanged = product.amount !== parsed.data.amount || product.currency !== parsed.data.currency;
    let stripeFields: Record<string, string> = {};
    if (priceChanged) {
      if (!profile.charges_enabled) {
        return genericError('Conclua o onboarding Stripe antes de gerar um novo link.', 403);
      }
      const limit = await rateLimit(supabase, request, 'product-link-replace', 20, 3600, user.id);
        if (!limit.allowed) {
          return rateLimitResponse(limit) ?? genericError('Limite de criação de links atingido. Tente mais tarde.', 429);
      }
      const replacement = await createReplacementPriceAndLink({
        stripeProductId: product.stripe_product_id,
        ownerId: user.id,
        productId: product.id,
        amount: parsed.data.amount,
        currency: parsed.data.currency
      });
      newLinkId = replacement.paymentLinkId;
      stripeFields = {
        stripe_price_id: replacement.priceId,
        stripe_payment_link_id: replacement.paymentLinkId,
        payment_link_url: replacement.paymentLinkUrl
      };
    }

    const service = createServiceClient();
    const { error } = await service.from('products').update({
      name: parsed.data.name,
      description: parsed.data.description,
      amount: parsed.data.amount,
      currency: parsed.data.currency,
      image_url: parsed.data.imageUrl ?? null,
      ...stripeFields
    }).eq('id', product.id).eq('owner_id', user.id);
    if (error) throw new Error(error.message);

    if (priceChanged) {
      try { await setPaymentLinkActive(product.stripe_payment_link_id, false); } catch (error) {
        logServerError('product_old_link_deactivate', error);
      }
    }
    return NextResponse.json({ message: 'Produto atualizado.' });
  } catch (error) {
    if (newLinkId) {
      try { await setPaymentLinkActive(newLinkId, false); } catch (cleanupError) {
        logServerError('product_update_cleanup', cleanupError);
      }
    }
    logServerError('product_update', error);
    return genericError('Não foi possível atualizar o produto.');
  }
}

export async function DELETE(request: NextRequest, { params }: Context) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const { supabase, user } = await requireUser();
  if (!user) return genericError('Sessão inválida.', 401);
  const { data: product } = await supabase
    .from('products').select('*').eq('id', params.id).eq('owner_id', user.id).single();
  if (!product) return genericError('Produto não encontrado.', 404);

  const { count } = await supabase
    .from('sales').select('id', { count: 'exact', head: true }).eq('product_id', product.id);
  if ((count ?? 0) > 0) {
    return genericError('Este produto tem vendas e não pode ser apagado. Desative o link.', 409);
  }

  try {
    await setPaymentLinkActive(product.stripe_payment_link_id, false);
    await deactivateStripeProduct(product.stripe_product_id);
    const service = createServiceClient();
    const { error } = await service.from('products').delete().eq('id', product.id).eq('owner_id', user.id);
    if (error) throw new Error(error.message);
    return NextResponse.json({ message: 'Produto apagado.' });
  } catch (error) {
    logServerError('product_delete', error);
    return genericError('Não foi possível apagar o produto.');
  }
}