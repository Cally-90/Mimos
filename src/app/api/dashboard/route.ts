import { NextResponse, type NextRequest } from 'next/server';
import { requireUser } from '@/lib/supabase/server';
import { getDashboardData, parseSalesFilters } from '@/lib/dashboard';
import { genericError, logServerError } from '@/lib/security';

export async function GET(request: NextRequest) {
  const { supabase, user, profile } = await requireUser();
  if (!user || !profile) return genericError('Sessão inválida.', 401);
  try {
    const filters = parseSalesFilters(request.nextUrl.searchParams);
    const granularityParam = request.nextUrl.searchParams.get('granularity');
    const granularity = granularityParam === 'week' || granularityParam === 'month' ? granularityParam : 'day';
    const data = await getDashboardData(supabase, user.id, filters, granularity);
    return NextResponse.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    logServerError('dashboard', error);
    return genericError('Não foi possível carregar o dashboard.');
  }
}