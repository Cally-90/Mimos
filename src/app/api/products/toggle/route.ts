import { NextResponse, type NextRequest } from 'next/server';
import { createServiceClient, requireUser } from '@/lib/supabase/server';
import { productToggleSchema } from '@/lib/validations';
import { setPaymentLinkActive } from '@/lib/stripe/payment-links';
import { genericError, logServerError, mutationGuard } from '@/lib/security';

export async function POST(request: NextRequest) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const { supabase, user, profile } = await requireUser();
  if (!user || !profile) return genericError('Sessão inválida.', 401);
  if (profile.status !== 'active') return genericError('Conta suspensa.', 403);
  const parsed = productToggleSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return genericError('Dados inválidos.');
  if (parsed.data.active && !profile.charges_enabled) {
    return genericError('Conclua o onboarding Stripe antes de ativar links.', 403);
  }

  const { data: product } = await supabase
    .from('products').select('id, stripe_payment_link_id')
    .eq('id', parsed.data.id).eq('owner_id', user.id).single();
  if (!product) return genericError('Produto não encontrado.', 404);

  try {
    await setPaymentLinkActive(product.stripe_payment_link_id, parsed.data.active);
    const service = createServiceClient();
    const { error } = await service.from('products').update({ active: parsed.data.active })
      .eq('id', product.id).eq('owner_id', user.id);
    if (error) throw new Error(error.message);
    return NextResponse.json({ message: parsed.data.active ? 'Link ativado.' : 'Link desativado.' });
  } catch (error) {
    logServerError('product_toggle', error);
    return genericError('Não foi possível alterar o estado do link.');
  }
}