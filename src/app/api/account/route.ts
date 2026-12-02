import { NextResponse, type NextRequest } from 'next/server';
import { createServiceClient, requireUser } from '@/lib/supabase/server';
import { genericError, logServerError, mutationGuard } from '@/lib/security';
import { deleteUserStorage } from '@/lib/storage';

export async function DELETE(request: NextRequest) {
  const blocked = mutationGuard(request);
  if (blocked) return blocked;
  const { supabase, user } = await requireUser();
  if (!user) return genericError('Sessão inválida.', 401);

  // 1. Ficheiros primeiro: se falhar, nada é eliminado e o pedido pode ser repetido.
  try {
    const service = createServiceClient();
    const cleanup = await deleteUserStorage(service, user.id);
    if (!cleanup.ok) {
      logServerError('account_storage_cleanup', cleanup.error);
      return genericError('Não foi possível remover os seus ficheiros. Tente novamente.', 503);
    }
  } catch (error) {
    logServerError('account_storage_cleanup', error);
    return genericError('Não foi possível remover os seus ficheiros. Tente novamente.', 503);
  }

  // 2. Conta: a função SQL valida saldo zero e saques pendentes/aprovados.
  const { error } = await supabase.rpc('delete_own_account');
  if (error) {
    const messages: Record<string, string> = {
      balance_not_zero: 'Só pode apagar a conta com saldo zero.',
      pending_withdrawals: 'Tem saques pendentes. Aguarde a conclusão antes de apagar a conta.'
    };
    return genericError(messages[error.message] ?? 'Não foi possível apagar a conta.', 409);
  }

  await supabase.auth.signOut();
  return NextResponse.json({ redirectTo: '/' });
}
