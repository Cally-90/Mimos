import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { rateLimit, rateLimitResponse } from '@/lib/security';

const request = () => new Request('http://localhost:3000/api/auth/login', {
  headers: { 'x-forwarded-for': '203.0.113.9' }
});

function clientReturning(result: { data: boolean | null; error: { message: string } | null }) {
  return { rpc: vi.fn().mockResolvedValue(result) } as unknown as SupabaseClient;
}

describe('limitador de pedidos', () => {
  it('aceita quando o RPC está dentro do limite', async () => {
    const supabase = clientReturning({ data: true, error: null });
    expect(await rateLimit(supabase, request(), 'auth-login', 10, 900, 'a@b.co')).toEqual({ allowed: true });
  });

  it('devolve 429 quando o limite foi excedido', async () => {
    const supabase = clientReturning({ data: false, error: null });
    const result = await rateLimit(supabase, request(), 'auth-login', 10, 900, 'a@b.co');
    expect(result).toEqual({ allowed: false, reason: 'exceeded' });
    expect(rateLimitResponse(result)?.status).toBe(429);
  });

  it('distingue indisponibilidade de excesso de tentativas', async () => {
    const supabase = clientReturning({ data: null, error: { message: 'fetch failed' } });
    const result = await rateLimit(supabase, request(), 'auth-login', 10, 900, 'a@b.co');
    expect(result).toEqual({ allowed: false, reason: 'unavailable' });
    expect(rateLimitResponse(result)?.status).toBe(503);
  });

  it('trata exceções de rede sem as mascarar como abuso', async () => {
    const supabase = {
      rpc: vi.fn().mockRejectedValue(new Error('fetch failed'))
    } as unknown as SupabaseClient;
    const result = await rateLimit(supabase, request(), 'auth-register', 5, 900);
    expect(result).toEqual({ allowed: false, reason: 'unavailable' });
  });

  it('não devolve resposta quando o pedido é permitido', async () => {
    expect(rateLimitResponse({ allowed: true })).toBeNull();
  });
});
