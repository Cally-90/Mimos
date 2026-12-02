import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/supabase/server';
import { genericError, mutationGuard } from '@/lib/security';
import { isOwnedStorageUrl } from '@/lib/storage';

const schema = z.object({ url: z.string().url().max(2000) });

export async function POST(request: NextRequest) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const { supabase, user } = await requireUser();
  if (!user) return genericError('Sessão inválida.', 401);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return genericError('Imagem inválida.');
  if (!isOwnedStorageUrl(parsed.data.url, user.id, 'avatars')) {
    return genericError('Imagem inválida.');
  }
  const { error } = await supabase.from('profiles').update({ avatar_url: parsed.data.url }).eq('id', user.id);
  if (error) return genericError('Não foi possível guardar o avatar.');
  return NextResponse.json({ message: 'Avatar atualizado.' });
}