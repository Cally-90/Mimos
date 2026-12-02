import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { deleteUserStorage } from '@/lib/storage';

type FileEntry = { id: string | null; name: string };

function storageClient(filesByBucket: Record<string, FileEntry[]>, failures: { list?: string; remove?: string } = {}) {
  const remove = vi.fn().mockImplementation(async (paths: string[]) => {
    if (failures.remove) return { data: null, error: { message: failures.remove } };
    return { data: paths.map((path) => ({ name: path })), error: null };
  });
  const list = vi.fn().mockImplementation(async (bucket: string) => {
    if (failures.list) return { data: null, error: { message: failures.list } };
    return { data: filesByBucket[bucket] ?? [], error: null };
  });
  const client = {
    storage: { from: (bucket: string) => ({ list: () => list(bucket), remove }) }
  } as unknown as SupabaseClient;
  return { client, remove };
}

describe('limpeza de ficheiros do utilizador', () => {
  it('remove os ficheiros dos dois buckets', async () => {
    const { client, remove } = storageClient({
      avatars: [{ id: 'a1', name: 'avatar.png' }],
      'product-images': [{ id: 'p1', name: 'produto.png' }, { id: 'p2', name: 'outro.png' }]
    });
    expect(await deleteUserStorage(client, 'user-1')).toEqual({ ok: true, removed: 3 });
    expect(remove).toHaveBeenCalledWith(['user-1/avatar.png']);
    expect(remove).toHaveBeenCalledWith(['user-1/produto.png', 'user-1/outro.png']);
  });

  it('ignora o marcador de pasta vazia e não chama remove sem ficheiros', async () => {
    const { client, remove } = storageClient({
      avatars: [{ id: null, name: '.emptyFolderPlaceholder' }],
      'product-images': []
    });
    expect(await deleteUserStorage(client, 'user-2')).toEqual({ ok: true, removed: 0 });
    expect(remove).not.toHaveBeenCalled();
  });

  it('falha fechado quando a listagem falha', async () => {
    const { client } = storageClient({}, { list: 'indisponível' });
    expect(await deleteUserStorage(client, 'user-3')).toEqual({ ok: false, error: 'list:avatars:indisponível' });
  });

  it('falha fechado quando a remoção falha', async () => {
    const { client } = storageClient(
      { avatars: [{ id: 'a1', name: 'avatar.png' }], 'product-images': [] },
      { remove: 'sem permissão' }
    );
    expect(await deleteUserStorage(client, 'user-4')).toEqual({ ok: false, error: 'remove:avatars:sem permissão' });
  });
});
