// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';

const anonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiJ9.signature';

import * as envModule from '@/lib/env';

const { resolveStripeMode } = envModule;

/**
 * `getPublicEnv` lê `process.env` em tempo de chamada, pelo que basta ajustar o
 * ambiente antes de invocar as funções — sem recarregar o módulo.
 */
async function loadEnv(overrides: Record<string, string | undefined>) {
  const previous: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(overrides)) {
    previous[key] = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  const restore = () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
  return { mod: envModule, restore };
}

describe('validação de configuração', () => {
  afterEach(() => { /* cada teste restaura o ambiente que alterou */ });

  it('rejeita a URL placeholder do .env.example', async () => {
    const { mod, restore } = await loadEnv({
      NEXT_PUBLIC_SUPABASE_URL: 'https://SEU-PROJETO.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey
    });
    expect(() => mod.getPublicEnv()).toThrow(/inválida/);
    restore();
  });

  it('rejeita uma chave pública truncada', async () => {
    const { mod, restore } = await loadEnv({
      NEXT_PUBLIC_SUPABASE_URL: 'https://abcdefghijkl.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'eyJ...'
    });
    expect(() => mod.getPublicEnv()).toThrow(/ANON_KEY/);
    restore();
  });

  it('aceita a configuração do projeto real', async () => {
    const { mod, restore } = await loadEnv({
      NEXT_PUBLIC_SUPABASE_URL: 'https://kyzdwppqtmvumxitfgjz.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey,
      NEXT_PUBLIC_APP_URL: 'https://mimos-lubra.vercel.app'
    });
    expect(mod.getPublicEnv()).toMatchObject({ appUrl: 'https://mimos-lubra.vercel.app' });
    restore();
  });

  it('expõe defaults de negócio sem exigir chaves secretas', async () => {
    const { mod, restore } = await loadEnv({
      NEXT_PUBLIC_SUPABASE_URL: 'https://kyzdwppqtmvumxitfgjz.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey,
      COMMISSION_PERCENT: undefined,
      STRIPE_SECRET_KEY: undefined
    });
    expect(mod.getBusinessDefaults()).toMatchObject({ commissionPercent: 10, holdDays: 7, minWithdrawal: 1000 });
    expect(() => mod.getServerEnv()).toThrow(/STRIPE_SECRET_KEY/);
    restore();
  });
});

describe('resolveStripeMode', () => {
  it('aceita as grafias canónicas', () => {
    expect(resolveStripeMode('test')).toBe('test');
    expect(resolveStripeMode('live')).toBe('live');
  });

  it('trata production/prod como live, não como test', () => {
    expect(resolveStripeMode('production')).toBe('live');
    expect(resolveStripeMode('PROD')).toBe('live');
    expect(resolveStripeMode('Live')).toBe('live');
  });

  it('cai em test para vazio ou desconhecido', () => {
    expect(resolveStripeMode('')).toBe('test');
    expect(resolveStripeMode(undefined)).toBe('test');
    expect(resolveStripeMode('test mode')).toBe('test');
  });
});
