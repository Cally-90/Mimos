import { NextResponse, type NextRequest } from 'next/server';
import { createServiceClient, requireUser } from '@/lib/supabase/server';
import { genericError, logServerError, mutationGuard } from '@/lib/security';

export async function DELETE(request: NextRequest) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const { supabase, user } = await requireUser();
  if (!user) return genericError('Sessão inválida.', 401);
  const { error } = await supabase.rpc('delete_own_account');
  if (error) {
    const messages: Record<string, string> = {
      balance_not_zero: 'Só pode apagar a conta com saldo zero.',
      pending_withdrawals: 'Tem saques pendentes. Aguarde a conclusão antes de apagar a conta.'
    };
    return genericError(messages[error.message] ?? 'Não foi possível apagar a conta.', 409);
  }
  try {
    const service = createServiceClient();
    for (const bucket of ['avatars', 'product-images']) {
      const { data: files } = await service.storage.from(bucket).list(user.id, { limit: 1000 });
      if (files && files.length > 0) {
        await service.storage.from(bucket).remove(files.map((file) => `${user.id}/${file.name}`));
      }
    }
  } catch (cleanupError) {
    logServerError('account_storage_cleanup', cleanupError);
  }

  await supabase.auth.signOut();
  return NextResponse.json({ redirectTo: '/' });
}