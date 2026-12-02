import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/supabase/server';
import { genericError, mutationGuard, clientIp } from '@/lib/security';

const schema = z.object({ userId: z.string().uuid(), status: z.enum(['active', 'suspended']) });

export async function POST(request: NextRequest) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const { supabase, user, isAdmin } = await requireAdmin();
  if (!user || !isAdmin) return genericError('Acesso negado.', 403);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return genericError('Dados inválidos.');
  const { error } = await supabase.rpc('admin_set_client_status', {
    p_user_id: parsed.data.userId,
    p_status: parsed.data.status,
    p_ip: clientIp(request)
  });
  if (error) return genericError('Não foi possível alterar o estado do cliente.');
  return NextResponse.json({ message: parsed.data.status === 'suspended' ? 'Cliente suspenso.' : 'Cliente reativado.' });
}