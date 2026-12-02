'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';

export function ClientStatusButton({ userId, status }: { userId: string; status: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  async function change() {
    const next = status === 'active' ? 'suspended' : 'active';
    if (!window.confirm(`${next === 'suspended' ? 'Suspender' : 'Reativar'} este cliente?`)) return;
    setLoading(true);
    const response = await fetch('/api/admin/clients/status', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId, status: next })
    });
    setLoading(false);
    if (response.ok) router.refresh();
    else window.alert('Não foi possível alterar o estado.');
  }
  return <Button size="sm" variant={status === 'active' ? 'destructive' : 'outline'} loading={loading} onClick={change}>
    {status === 'active' ? 'Suspender' : 'Reativar'}
  </Button>;
}
