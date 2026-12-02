'use client';

import { FormEvent, useMemo, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ImagePlus, Link2, Pencil, Plus, Power, Trash2, X } from 'lucide-react';
import { CopyLinkButton, WhatsAppShareButton } from '@/components/copy-button';
import { Alert, Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, Label } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select, Textarea } from '@/components/ui/input';
import { formatCurrency } from '@/lib/utils';

export interface ProductRow {
  id: string;
  name: string;
  description: string;
  amount: number;
  currency: string;
  image_url: string | null;
  payment_link_url: string;
  active: boolean;
  created_at: string;
}

interface FormState {
  id?: string;
  name: string;
  description: string;
  price: string;
  currency: string;
  imageUrl: string | null;
}

const emptyForm: FormState = { name: '', description: '', price: '', currency: 'eur', imageUrl: null };

function parsePriceToCents(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [units, decimals = ''] = normalized.split('.');
  const cents = Number(units) * 100 + Number(decimals.padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : null;
}

export function ProductManager({ products, canCreate }: { products: ProductRow[]; canCreate: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const preview = useMemo(() => file ? URL.createObjectURL(file) : form.imageUrl, [file, form.imageUrl]);

  function edit(product: ProductRow) {
    setForm({
      id: product.id,
      name: product.name,
      description: product.description,
      price: (product.amount / 100).toFixed(2),
      currency: product.currency,
      imageUrl: product.image_url
    });
    setFile(null);
    setOpen(true);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage(null);
    const amount = parsePriceToCents(form.price);
    if (amount === null || amount < 50) {
      setMessage({ type: 'error', text: 'Indique um preço válido, com no máximo duas casas decimais (mínimo 0,50).' });
      return;
    }
    setLoading(true);
    try {
      let imageUrl = form.imageUrl;
      if (file) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
          throw new Error('A imagem deve ser JPEG, PNG ou WebP e ter no máximo 5 MB.');
        }
        const upload = new FormData();
        upload.set('file', file);
        upload.set('purpose', 'product');
        const uploadResponse = await fetch('/api/uploads', { method: 'POST', body: upload });
        const uploadData = await uploadResponse.json() as { url?: string; error?: string };
        if (!uploadResponse.ok || !uploadData.url) throw new Error(uploadData.error ?? 'Falha no upload.');
        imageUrl = uploadData.url;
      }
      const response = await fetch(form.id ? `/api/products/${form.id}` : '/api/products', {
        method: form.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.name, description: form.description, amount, currency: form.currency, imageUrl })
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? 'Não foi possível guardar.');
      setMessage({ type: 'success', text: form.id ? 'Produto atualizado.' : 'Produto e link de pagamento criados.' });
      setOpen(false);
      setForm(emptyForm);
      setFile(null);
      router.refresh();
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : 'Erro inesperado.' });
    } finally {
      setLoading(false);
    }
  }

  async function toggle(product: ProductRow) {
    setMessage(null);
    const response = await fetch('/api/products/toggle', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: product.id, active: !product.active })
    });
    const data = await response.json() as { error?: string; message?: string };
    if (!response.ok) setMessage({ type: 'error', text: data.error ?? 'Falha ao alterar o link.' });
    else { setMessage({ type: 'success', text: data.message ?? 'Estado alterado.' }); router.refresh(); }
  }

  async function remove(product: ProductRow) {
    if (!window.confirm(`Apagar "${product.name}"? Esta ação não pode ser anulada.`)) return;
    const response = await fetch(`/api/products/${product.id}`, { method: 'DELETE' });
    const data = await response.json() as { error?: string; message?: string };
    if (!response.ok) setMessage({ type: 'error', text: data.error ?? 'Falha ao apagar.' });
    else { setMessage({ type: 'success', text: data.message ?? 'Produto apagado.' }); router.refresh(); }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div><h1 className="text-2xl font-bold sm:text-3xl">Produtos e links</h1>
          <p className="mt-1 text-sm text-muted-foreground">Cada produto tem um Payment Link seguro da Stripe.</p></div>
        <Button disabled={!canCreate} onClick={() => { setForm(emptyForm); setFile(null); setOpen(true); }}>
          <Plus className="h-4 w-4" />Novo produto
        </Button>
      </div>
      {!canCreate ? <Alert>Ative os recebimentos Stripe e conclua o onboarding antes de criar links. <a className="font-medium underline" href="/dashboard/settings">Ir para definições</a>.</Alert> : null}
      {message ? <Alert variant={message.type === 'error' ? 'destructive' : 'success'}>{message.text}</Alert> : null}

      {open ? (
        <Card>
          <CardHeader className="flex flex-row items-start justify-between">
            <div><CardTitle>{form.id ? 'Editar produto' : 'Novo produto'}</CardTitle>
              <CardDescription>O preço é sempre guardado em cêntimos no servidor.</CardDescription></div>
            <Button variant="ghost" size="icon" aria-label="Fechar" onClick={() => setOpen(false)}><X className="h-4 w-4" /></Button>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="product-name">Nome</Label>
                <Input id="product-name" required minLength={2} maxLength={120} value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2"><Label htmlFor="product-price">Preço</Label>
                  <Input id="product-price" required inputMode="decimal" placeholder="19,90" value={form.price}
                    onChange={(event) => setForm({ ...form, price: event.target.value })} /></div>
                <div className="space-y-2"><Label htmlFor="product-currency">Moeda</Label>
                  <Select id="product-currency" value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value })}>
                    <option value="eur">EUR</option><option value="usd">USD</option><option value="gbp">GBP</option>
                    <option value="brl">BRL</option><option value="mzn">MZN</option>
                  </Select></div>
              </div>
              <div className="space-y-2 md:col-span-2"><Label htmlFor="product-description">Descrição</Label>
                <Textarea id="product-description" maxLength={2000} value={form.description}
                  onChange={(event) => setForm({ ...form, description: event.target.value })} /></div>
              <div className="space-y-2 md:col-span-2"><Label htmlFor="product-image">Imagem (JPEG, PNG ou WebP, máx. 5 MB)</Label>
                <div className="flex items-center gap-4">
                  {preview ? <Image src={preview} alt="Pré-visualização" width={72} height={72} className="h-18 w-18 rounded-md border object-cover" unoptimized /> : null}
                  <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed px-4 py-3 text-sm hover:bg-accent">
                    <ImagePlus className="h-4 w-4" />{file ? file.name : 'Escolher imagem'}
                    <input id="product-image" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only"
                      onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
                  </label>
                </div>
              </div>
              <div className="md:col-span-2"><Button loading={loading} type="submit">{form.id ? 'Guardar alterações' : 'Criar produto e link'}</Button></div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {products.length === 0 ? (
        <Card><CardContent className="flex flex-col items-center py-16 text-center">
          <Link2 className="h-10 w-10 text-muted-foreground" />
          <h2 className="mt-4 font-semibold">Ainda não tem produtos</h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">Crie o primeiro produto para gerar um link de pagamento pronto a partilhar.</p>
        </CardContent></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {products.map((product) => (
            <Card key={product.id} className="flex min-w-0 flex-col overflow-hidden">
              {product.image_url ? <Image src={product.image_url} alt="" width={600} height={300} className="h-40 w-full object-cover" /> :
                <div className="flex h-40 items-center justify-center bg-gradient-to-br from-primary/15 to-fuchsia-500/10"><Link2 className="h-10 w-10 text-primary/60" /></div>}
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="truncate">{product.name}</CardTitle>
                  <Badge variant={product.active ? 'success' : 'secondary'}>{product.active ? 'Ativo' : 'Inativo'}</Badge>
                </div>
                <CardDescription className="line-clamp-2 min-h-10">{product.description || 'Sem descrição.'}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col gap-4">
                <p className="text-2xl font-bold">{formatCurrency(product.amount, product.currency)}</p>
                <p className="truncate rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">{product.payment_link_url}</p>
                <div className="mt-auto flex flex-wrap gap-2">
                  <CopyLinkButton url={product.payment_link_url} />
                  <WhatsAppShareButton url={product.payment_link_url} productName={product.name} />
                </div>
                <div className="flex flex-wrap gap-2 border-t pt-3">
                  <Button variant="ghost" size="sm" onClick={() => edit(product)}><Pencil className="h-4 w-4" />Editar</Button>
                  <Button variant="ghost" size="sm" onClick={() => toggle(product)}><Power className="h-4 w-4" />{product.active ? 'Desativar' : 'Ativar'}</Button>
                  <Button variant="ghost" size="sm" className="text-destructive" onClick={() => remove(product)}><Trash2 className="h-4 w-4" />Apagar</Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
