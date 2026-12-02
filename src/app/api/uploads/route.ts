import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { requireUser } from '@/lib/supabase/server';
import { getPublicEnv } from '@/lib/env';
import { genericError, logServerError, mutationGuard, rateLimit, rateLimitResponse } from '@/lib/security';

const mimeExtensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
};
const maxBytes = 5 * 1024 * 1024;

export async function POST(request: NextRequest) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const { supabase, user, profile } = await requireUser();
  if (!user || !profile) return genericError('Sessão inválida.', 401);
  if (profile.status !== 'active') return genericError('Conta suspensa.', 403);
  const limit = await rateLimit(supabase, request, 'upload', 30, 3600, user.id);
    if (!limit.allowed) {
      return rateLimitResponse(limit) ?? genericError('Limite de uploads atingido.', 429);
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  const purpose = form?.get('purpose');
  if (!(file instanceof File)) return genericError('Selecione uma imagem.');
  if (purpose !== 'product' && purpose !== 'avatar') return genericError('Finalidade inválida.');
  const extension = mimeExtensions[file.type];
  if (!extension) return genericError('Use uma imagem JPEG, PNG ou WebP.');
  if (file.size === 0 || file.size > maxBytes) return genericError('A imagem deve ter no máximo 5 MB.');

  const bytes = new Uint8Array(await file.arrayBuffer());
  const signatureValid = (
    (file.type === 'image/jpeg' && bytes[0] === 0xff && bytes[1] === 0xd8)
    || (file.type === 'image/png' && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
    || (file.type === 'image/webp' && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
      && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50)
  );
  if (!signatureValid) return genericError('O conteúdo do ficheiro não corresponde a uma imagem válida.');

  const bucket = purpose === 'avatar' ? 'avatars' : 'product-images';
  const path = `${user.id}/${randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from(bucket).upload(path, bytes, {
    contentType: file.type,
    cacheControl: '31536000',
    upsert: false
  });
  if (error) {
    logServerError('upload', error);
    return genericError('Não foi possível carregar a imagem.');
  }
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  const publicUrl = new URL(data.publicUrl);
  const expected = new URL(getPublicEnv().supabaseUrl);
  if (publicUrl.host !== expected.host) return genericError('URL de imagem inválida.');
  return NextResponse.json({ url: data.publicUrl, path }, { status: 201 });
}