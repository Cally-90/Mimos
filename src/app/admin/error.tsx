'use client';

import { Button } from '@/components/ui/button';

export default function AdminError({ reset }: { error: Error; reset: () => void }) {
  return <div role="alert" className="rounded-lg border bg-card p-8 text-center"><h2 className="font-semibold">Erro ao carregar a área administrativa</h2>
    <p className="mt-2 text-sm text-muted-foreground">Tente novamente. Se o problema continuar, verifique os logs do servidor.</p>
    <Button className="mt-4" onClick={reset}>Tentar novamente</Button></div>;
}
