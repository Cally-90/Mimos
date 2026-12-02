'use client';

import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
    <AlertTriangle className="h-10 w-10 text-destructive" /><h1 className="mt-4 text-xl font-semibold">Não foi possível carregar esta página</h1>
    <p className="mt-2 max-w-md text-sm text-muted-foreground">Ocorreu um erro inesperado. Os detalhes foram registados no servidor; tente novamente.</p>
    <Button className="mt-5" onClick={reset}>Tentar novamente</Button>
  </main>;
}
