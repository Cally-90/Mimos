import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** Token apenas para o canal Realtime; nunca é persistido em cookie ou storage JS. */
export async function GET() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getSession();
  const headers = { 'Cache-Control': 'private, no-store, max-age=0' };
  if (error || !data.session) return NextResponse.json({ token: null }, { headers });
  return NextResponse.json({ token: data.session.access_token }, { headers });
}
