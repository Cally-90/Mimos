import { NextResponse, type NextRequest } from 'next/server';
import { createServiceClient, requireUser } from '@/lib/supabase/server';
import { createAccountOnboardingLink, createExpressAccount } from '@/lib/stripe/payment-links';
import { genericError, logServerError, mutationGuard, rateLimit, rateLimitResponse } from '@/lib/security';
import { isStripeConfigured } from '@/lib/stripe/server';

export async function POST(request: NextRequest) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const { supabase, user, profile } = await requireUser();
  if (!user || !profile) return genericError('Sessão inválida.', 401);
  if (profile.status !== 'active') return genericError('Conta suspensa.', 403);
  if (!isStripeConfigured()) {
    return genericError('Os recebimentos ainda não estão configurados nesta instalação.', 503);
  }
  const limit = await rateLimit(supabase, request, 'stripe-connect', 5, 900, user.id);
  if (!limit.allowed) {
    return rateLimitResponse(limit) ?? genericError('Demasiadas tentativas.', 429);
  }
  try {
    let accountId = profile.stripe_account_id as string | null;
    if (!accountId) {
      const account = await createExpressAccount({
        email: user.email ?? profile.email,
        country: profile.country ?? undefined,
        userId: user.id
      });
      accountId = account.id;
      const service = createServiceClient();
      const { error } = await service.rpc('link_stripe_account_for_user', {
        p_user_id: user.id,
        p_account_id: accountId
      });
      if (error) throw new Error(`link_stripe_account: ${error.message}`);
    }
    const url = await createAccountOnboardingLink(accountId);
    return NextResponse.json({ url });
  } catch (error) {
    logServerError('stripe_connect', error);
    return genericError('Não foi possível iniciar a ativação de recebimentos.');
  }
}