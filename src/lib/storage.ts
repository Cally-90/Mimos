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