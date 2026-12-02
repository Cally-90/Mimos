import { Resend } from 'resend';
import { formatCurrency } from '@/lib/utils';

let resend: Resend | null = null;

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
  })[character] ?? character);
}

export async function sendEmail(input: {
  to: string;
  subject: string;
  title: string;
  body: string;
  action?: { label: string; url: string };
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    console.error('email_not_configured', { to: input.to, subject: input.subject });
    return false;
  }
  try {
    resend ??= new Resend(apiKey);
    const action = input.action
      ? `<p style="margin:28px 0"><a href="${escapeHtml(input.action.url)}" style="background:#6d28d9;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">${escapeHtml(input.action.label)}</a></p>`
      : '';
    const { error } = await resend.emails.send({
      from,
      to: input.to,
      subject: input.subject,
      html: `<div style="font-family:Arial,sans-serif;max-width:580px;margin:auto;color:#18181b"><h1 style="font-size:22px">${escapeHtml(input.title)}</h1><p style="line-height:1.6;white-space:pre-line">${escapeHtml(input.body)}</p>${action}<p style="font-size:12px;color:#71717a">Mimos · Pagamentos processados com segurança pela Stripe.</p></div>`,
      text: `${input.title}\n\n${input.body}${input.action ? `\n\n${input.action.label}: ${input.action.url}` : ''}`
    });
    if (error) {
      console.error('email_send_error', error);
      return false;
    }
    return true;
  } catch (error) {
    console.error('email_send_exception', error);
    return false;
  }
}

export async function sendSaleEmail(input: {
  to: string;
  productName: string;
  grossAmount: number;
  netAmount: number;
  currency: string;
  saleId: string;
}): Promise<boolean> {
  return sendEmail({
    to: input.to,
    subject: `Nova venda: ${formatCurrency(input.grossAmount, input.currency)}`,
    title: 'Venda confirmada',
    body: `O produto "${input.productName}" foi vendido.\n\nValor bruto: ${formatCurrency(input.grossAmount, input.currency)}\nValor líquido creditado: ${formatCurrency(input.netAmount, input.currency)}`,
    action: { label: 'Ver venda', url: `${process.env.NEXT_PUBLIC_APP_URL ?? ''}/dashboard/sales/${input.saleId}` }
  });
}

export async function sendWithdrawalStatusEmail(input: {
  to: string;
  status: string;
  amount: number;
  currency: string;
  reason?: string | null;
}): Promise<boolean> {
  const labels: Record<string, string> = {
    pending: 'Pedido de saque recebido',
    approved: 'Saque aprovado',
    paid: 'Saque pago',
    rejected: 'Saque rejeitado',
    failed: 'Falha no saque',
    cancelled: 'Saque cancelado'
  };
  return sendEmail({
    to: input.to,
    subject: labels[input.status] ?? 'Atualização do saque',
    title: labels[input.status] ?? 'Atualização do saque',
    body: `O seu pedido de ${formatCurrency(input.amount, input.currency)} está agora com o estado "${input.status}".${input.reason ? `\n\nMotivo: ${input.reason}` : ''}`,
    action: { label: 'Ver saques', url: `${process.env.NEXT_PUBLIC_APP_URL ?? ''}/dashboard/withdrawals` }
  });
}

export async function sendAdminWithdrawalAlert(input: {
  amount: number;
  currency: string;
  withdrawalId: string;
  customerEmail: string;
}): Promise<boolean> {
  const to = process.env.ADMIN_ALERT_EMAIL;
  if (!to) return false;
  return sendEmail({
    to,
    subject: 'Saque elevado requer revisão',
    title: 'Alerta de segurança',
    body: `${input.customerEmail} pediu um saque de ${formatCurrency(input.amount, input.currency)} (pedido ${input.withdrawalId}).`,
    action: { label: 'Rever saque', url: `${process.env.NEXT_PUBLIC_APP_URL ?? ''}/admin/withdrawals` }
  });
}