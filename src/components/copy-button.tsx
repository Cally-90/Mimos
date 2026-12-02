'use client';

import { useState } from 'react';
import { Check, Copy, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function CopyLinkButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button type="button" variant="outline" size="sm" onClick={async () => {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }}>
      {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      {copied ? 'Copiado' : 'Copiar link'}
    </Button>
  );
}

export function WhatsAppShareButton({ url, productName }: { url: string; productName: string }) {
  const text = encodeURIComponent(`Olá! Aqui está o link para comprar ${productName}: ${url}`);
  return (
    <a href={`https://wa.me/?text=${text}`} target="_blank" rel="noopener noreferrer"
      className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-input bg-background px-3 text-sm font-medium hover:bg-accent">
      <MessageCircle className="h-4 w-4" /> WhatsApp
    </a>
  );
}
