import { createHash } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';

export function clientIp(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    ?? request.headers.get('x-real-ip')
    ?? 'unknown';
}

export function assertSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || !host) return false;
  try {
    const originUrl = new URL(origin);
    const expectedHosts = new Set([host, new URL(process.env.NEXT_PUBLIC_APP_URL ?? `https://${host}`).host]);
    return originUrl.host !== '' && expectedHosts.has(originUrl.host);
  } catch {
    return false;
  }
}

export function mutationGuard(request: Request): NextResponse | null {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ error: 'Pedido inválido.' }, { status: 403 });
  }
  return null;
}

export async function rateLimit(
  supabase: SupabaseClient,
  request: Request,
  action: string,
  limit: number,
  windowSeconds: number,
  subject?: string
): Promise<boolean> {
  const fingerprint = createHash('sha256')
    .update(`${action}:${clientIp(request)}:${subject ?? ''}`)
    .digest('hex');
  const { data, error } = await supabase.rpc('consume_rate_limit', {
    p_key: `${action}:${fingerprint}`,
    p_limit: limit,
    p_window_seconds: windowSeconds
  });
  if (error) {
    console.error('rate_limit_error', { action, message: error.message });
    return false;
  }
  return data === true;
}

export function genericError(message = 'Não foi possível concluir o pedido.', status = 400): NextResponse {
  return NextResponse.json({ error: message }, { status });
}

export function logServerError(scope: string, error: unknown): void {
  const detail = error instanceof Error ? { message: error.message, stack: error.stack } : error;
  console.error(scope, detail);
}

export function isSafeNextPath(value: string | null): value is string {
  return Boolean(value && value.startsWith('/') && !value.startsWith('//'));
}

export function requireJson(request: NextRequest): boolean {
  return request.headers.get('content-type')?.includes('application/json') ?? false;
}