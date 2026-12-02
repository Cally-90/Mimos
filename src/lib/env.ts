import { z } from 'zod';

const numeric = (fallback: number, min: number, max: number) =>
  z.coerce.number().min(min).max(max).catch(fallback);

export function getPublicEnv(): { supabaseUrl: string; supabaseAnonKey: string; appUrl: string } {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Configuração pública do Supabase em falta.');
  }
  // Placeholders do .env.example (ou valores truncados) passariam a validação de presença
  // mas falhariam de forma silenciosa em produção. Falhamos imediatamente.
  try {
    const parsedUrl = new URL(supabaseUrl);
    if (parsedUrl.protocol !== 'https:' || /SEU-PROJETO|example|localhost|127\.0\.0\.1/i.test(parsedUrl.host)) {
      throw new Error('URL do Supabase inválida.');
    }
  } catch {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL inválida: use https://SEU_PROJETO.supabase.co.');
  }
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(supabaseAnonKey)) {
    throw new Error('NEXT_PUBLIC_SUPABASE_ANON_KEY inválida: é necessário o token completo.');
  }
  return {
    supabaseUrl,
    supabaseAnonKey,
    appUrl: process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'
  };
}

/**
 * Defaults de negócio. Não dependem de segredos, pelo que páginas que só mostram
 * limites (ex.: /admin/settings) continuam a renderizar sem chaves Stripe.
 */
export function getBusinessDefaults() {
  return {
    commissionPercent: numeric(10, 0, 100).parse(process.env.COMMISSION_PERCENT),
    holdDays: numeric(7, 0, 365).parse(process.env.HOLD_DAYS),
    minWithdrawal: numeric(1000, 1, 100_000_000).parse(process.env.MIN_WITHDRAWAL),
    maxWithdrawal: numeric(500_000, 1, 100_000_000).parse(process.env.MAX_WITHDRAWAL),
    maxDailyWithdrawals: numeric(3, 1, 100).parse(process.env.MAX_DAILY_WITHDRAWALS),
    metaVolume: numeric(1_000_000, 1, 1_000_000_000).parse(process.env.META_VOLUME),
    adminWithdrawalAlert: numeric(100_000, 0, 100_000_000).parse(process.env.ADMIN_WITHDRAWAL_ALERT)
  };
}

/**
 * O valor canónico é `test` ou `live`, mas na Vercel é comum aparecer
 * `production`/`prod` (ou `test mode`). Antes, qualquer grafia diferente de
 * `live` era tratada como `test`, pelo que uma `sk_live_` legítima era
 * rejeitada; agora as duas famílias de grafias são reconhecidas.
 */
export function resolveStripeMode(value = process.env.STRIPE_MODE): 'test' | 'live' {
  const raw = (value ?? '').trim().toLowerCase();
  if (raw.startsWith('live') || raw.startsWith('prod')) return 'live';
  return 'test';
}

export function getServerEnv() {
  const publicEnv = getPublicEnv();
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
  const stripeMode = resolveStripeMode();
  if (!stripeSecretKey || !new RegExp(`^sk_${stripeMode}_`).test(stripeSecretKey)) {
    throw new Error(`STRIPE_SECRET_KEY inválida para STRIPE_MODE=${stripeMode}.`);
  }
  return {
    ...publicEnv,
    stripeSecretKey,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
    resendApiKey: process.env.RESEND_API_KEY ?? '',
    emailFrom: process.env.EMAIL_FROM ?? '',
    adminAlertEmail: process.env.ADMIN_ALERT_EMAIL ?? '',
    stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? '',
    defaults: getBusinessDefaults()
  };
}

export function requireServiceRoleKey(): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY em falta.');
  return key;
}

export function requireWebhookSecret(): string {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new Error('STRIPE_WEBHOOK_SECRET em falta.');
  return secret;
}