import { Logo } from '@/components/logo';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function SuspendedPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader><Logo /><CardTitle className="pt-4">Conta suspensa</CardTitle>
          <CardDescription>O acesso foi suspenso por um administrador. Contacte o suporte para esclarecer a situação.</CardDescription>
        </CardHeader>
        <CardContent><a className="text-sm text-primary underline" href="mailto:suporte@mimos.app">suporte@mimos.app</a></CardContent>
      </Card>
    </main>
  );
}
