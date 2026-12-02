import type { SupabaseClient } from '@supabase/supabase-js';
import { getPublicEnv } from '@/lib/env';

export function isOwnedStorageUrl(
  value: string | null | undefined,
  userId: string,
  bucket: 'product-images' | 'avatars'
): boolean {
  if (!value) return true;
  try {
    const url = new URL(value);
    const supabase = new URL(getPublicEnv().supabaseUrl);
    const expectedPrefix = `/storage/v1/object/public/${bucket}/${userId}/`;
    return url.protocol === supabase.protocol && url.host === supabase.host && url.pathname.startsWith(expectedPrefix);
  } catch {
    return false;
  }
}

export const USER_BUCKETS = ['avatars', 'product-images'] as const;

/**
 * Remove todos os ficheiros do utilizador pela Storage API.
 * É chamado ANTES de `delete_own_account()`: se a remoção falhar, a conta não é
 * apagada e o utilizador pode tentar novamente sem perder os ficheiros órfãos.
 */
export async function deleteUserStorage(
  client: SupabaseClient,
  userId: string
): Promise<{ ok: true; removed: number } | { ok: false; error: string }> {
  let removed = 0;
  for (const bucket of USER_BUCKETS) {
    const { data: files, error: listError } = await client.storage.from(bucket).list(userId, { limit: 1000 });
    if (listError) return { ok: false, error: `list:${bucket}:${listError.message}` };
    const paths = (files ?? [])
      .filter((file) => file.id !== null && file.name !== '.emptyFolderPlaceholder')
      .map((file) => `${userId}/${file.name}`);
    if (paths.length === 0) continue;
    const { error: removeError } = await client.storage.from(bucket).remove(paths);
    if (removeError) return { ok: false, error: `remove:${bucket}:${removeError.message}` };
    removed += paths.length;
  }
  return { ok: true, removed };
}
