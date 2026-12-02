import { NextResponse, type NextRequest } from 'next/server';
import { requireUser } from '@/lib/supabase/server';
import { getSalesList, parseSalesFilters } from '@/lib/dashboard';
import { genericError, logServerError } from '@/lib/security';

export async function GET(request: NextRequest) {
  const { supabase, user } = await requireUser();
  if (!user) return genericError('Sessão inválida.', 401);
  try {
    const filters = parseSalesFilters(request.nextUrl.searchParams);
    const result = await getSalesList(supabase, user.id, filters);
    return NextResponse.json({ ...result, filters }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    logServerError('sales_list', error);
    return genericError('Não foi possível carregar as vendas.');
  }
}