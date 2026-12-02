'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Chrome } from 'lucide-react';
import { Alert, Card, CardContent, CardDescription, CardHeader, CardTitle, Label } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

async function responseJson(response: Response): Promise<{ error?: string; message?: string; url?: string; redirectTo?: string }> {
  return await response.json() as { error?: string; message?: string; url?: string; redirectTo?: string };
}

function useAsyncAction() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  return { loading, setLoading, error, setError, success, setSuccess };
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const state = useAsyncAction();
  const next = params.get('next');
  const safeNext = next?.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    state.setLoading(true); state.setError(null);
    const form = new FormData(event.currentTarget);
    const response = await fetch('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: form.get('email'), password: form.get('password') })
    });
    const data = await responseJson(response);
    if (!response.ok) { state.setError(data.error ?? 'Não foi possível entrar.'); state.setLoading(false); return; }
    router.push(safeNext);
    router.refresh();
  }

  async function google() {
    state.setLoading(true); state.setError(null);
    const response = await fetch('/api/auth/google', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ next: safeNext })
    });
    const data = await responseJson(response);
    if (!response.ok || !data.url) { state.setError(data.error ?? 'Falha no login Google.'); state.setLoading(false); return; }
    window.location.href = data.url;
  }

  return <AuthCard title="Bem-vindo de volta" description="Entre para gerir os seus links e vendas.">
    {params.get('error') === 'confirmation' ? <Alert variant="destructive">Não foi possível confirmar o email. Peça uma nova ligação.</Alert> : null}
    <form onSubmit={submit} className="space-y-4">
      <Field label="Email" name="email" type="email" autoComplete="email" />
      <div className="space-y-2"><div className="flex items-center justify-between"><Label htmlFor="password">Senha</Label>
        <Link href="/forgot-password" className="text-xs text-primary hover:underline">Esqueceu-se?</Link></div>
        <Input id="password" name="password" type="password" autoComplete="current-password" required /></div>
      {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
      <Button className="w-full" type="submit" loading={state.loading}>Entrar</Button>
    </form>
    <Divider /><Button className="w-full" variant="outline" onClick={google} disabled={state.loading}><Chrome className="h-4 w-4" />Continuar com Google</Button>
    <p className="text-center text-sm text-muted-foreground">Ainda não tem conta? <Link href="/register" className="text-primary hover:underline">Criar conta</Link></p>
  </AuthCard>;
}

export function RegisterForm() {
  const state = useAsyncAction();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    state.setLoading(true); state.setError(null); state.setSuccess(null);
    const form = new FormData(event.currentTarget);
    const response = await fetch('/api/auth/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: form.get('fullName'), email: form.get('email'), password: form.get('password'),
        acceptedTerms: form.get('acceptedTerms') === 'on'
      })
    });
    const data = await responseJson(response);
    if (!response.ok) state.setError(data.error ?? 'Não foi possível registar.');
    else state.setSuccess(data.message ?? 'Conta criada. Confirme o email.');
    state.setLoading(false);
  }
  return <AuthCard title="Crie a sua conta" description="Comece a vender com links de pagamento em minutos.">
    {state.success ? <Alert variant="success">{state.success} <Link href="/login" className="font-medium underline">Ir para login</Link></Alert> : (
      <form onSubmit={submit} className="space-y-4">
        <Field label="Nome completo" name="fullName" autoComplete="name" />
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <div className="space-y-2"><Label htmlFor="password">Senha</Label><Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} />
          <p className="text-xs text-muted-foreground">Mínimo 10 caracteres, com maiúscula, minúscula e número.</p></div>
        <label className="flex items-start gap-2 text-sm"><input name="acceptedTerms" type="checkbox" required className="mt-1" />
          <span>Aceito os <Link href="/termos" className="text-primary underline">Termos de Uso</Link> e a <Link href="/privacidade" className="text-primary underline">Política de Privacidade</Link>.</span></label>
        {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
        <Button className="w-full" type="submit" loading={state.loading}>Criar conta</Button>
      </form>
    )}
    <p className="text-center text-sm text-muted-foreground">Já tem conta? <Link href="/login" className="text-primary hover:underline">Entrar</Link></p>
  </AuthCard>;
}

export function ForgotPasswordForm() {
  const state = useAsyncAction();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); state.setLoading(true); state.setError(null);
    const form = new FormData(event.currentTarget);
    const response = await fetch('/api/auth/forgot-password', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: form.get('email') })
    });
    const data = await responseJson(response);
    if (!response.ok) state.setError(data.error ?? 'Falha no pedido.');
    else state.setSuccess(data.message ?? 'Verifique o seu email.');
    state.setLoading(false);
  }
  return <AuthCard title="Recuperar senha" description="Enviamos uma ligação segura para o seu email.">
    {state.success ? <Alert variant="success">{state.success}</Alert> : <form onSubmit={submit} className="space-y-4"><Field label="Email" name="email" type="email" autoComplete="email" />
      {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}<Button className="w-full" type="submit" loading={state.loading}>Enviar instruções</Button></form>}
    <p className="text-center text-sm"><Link href="/login" className="text-primary hover:underline">Voltar ao login</Link></p>
  </AuthCard>;
}

export function ResetPasswordForm() {
  const router = useRouter();
  const state = useAsyncAction();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); state.setLoading(true); state.setError(null);
    const form = new FormData(event.currentTarget);
    const response = await fetch('/api/auth/reset-password', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: form.get('password'), confirmation: form.get('confirmation') })
    });
    const data = await responseJson(response);
    if (!response.ok) { state.setError(data.error ?? 'Falha ao redefinir.'); state.setLoading(false); return; }
    state.setSuccess(data.message ?? 'Senha alterada.');
    window.setTimeout(() => { router.push('/dashboard'); router.refresh(); }, 1200);
  }
  return <AuthCard title="Definir nova senha" description="Escolha uma senha forte que não use noutros serviços.">
    <form onSubmit={submit} className="space-y-4"><Input name="password" type="password" autoComplete="new-password" required minLength={10} placeholder="Nova senha" />
      <Input name="confirmation" type="password" autoComplete="new-password" required placeholder="Confirmar senha" />
      {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}{state.success ? <Alert variant="success">{state.success}</Alert> : null}
      <Button className="w-full" type="submit" loading={state.loading}>Guardar nova senha</Button></form>
  </AuthCard>;
}

function AuthCard({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return <Card className="w-full max-w-md"><CardHeader><CardTitle className="text-2xl">{title}</CardTitle><CardDescription>{description}</CardDescription></CardHeader>
    <CardContent className="space-y-5">{children}</CardContent></Card>;
}
function Field({ label, name, type = 'text', autoComplete }: { label: string; name: string; type?: string; autoComplete?: string }) {
  return <div className="space-y-2"><Label htmlFor={name}>{label}</Label><Input id={name} name={name} type={type} autoComplete={autoComplete} required /></div>;
}
function Divider() {
  return <div className="relative text-center text-xs text-muted-foreground"><span className="bg-card px-2">ou</span><div className="absolute left-0 top-1/2 -z-10 w-full border-t" /></div>;
}
