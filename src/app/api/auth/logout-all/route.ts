import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { mutationGuard } from '@/lib/security';

export async function POST(request: NextRequest) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: 'global' });
  return NextResponse.json({ redirectTo: '/login' });
}