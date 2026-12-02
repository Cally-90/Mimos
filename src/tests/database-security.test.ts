import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const sql = readFileSync(path.resolve(__dirname, '../../supabase/migrations/20261202000000_initial.sql'), 'utf8');

describe('invariantes de segurança da base de dados', () => {
  it.each(['profiles', 'products', 'sales', 'stripe_events', 'ledger', 'withdrawal_requests', 'audit_log', 'platform_settings', 'rate_limits'])(
    'ativa RLS em %s', (table) => {
      expect(sql).toContain(`alter table public.${table} enable row level security`);
    }
  );

  it('bloqueia a linha do perfil durante a criação do saque e verifica saldo', () => {
    const fn = sql.slice(sql.indexOf('create or replace function public.create_withdrawal_request'));
    expect(fn).toContain('for update');
    expect(fn).toContain('available_amount < p_amount');
    expect(fn).toContain("status = 'pending'");
    expect(fn).toContain("'withdrawal_hold', -p_amount");
  });

  it('não concede UPDATE/DELETE no ledger nem no audit_log', () => {
    expect(sql).toContain('revoke update, delete on public.ledger from service_role');
    expect(sql).toContain('revoke update, delete on public.audit_log from service_role');
    expect(sql).toContain('revoke insert, update, delete on public.ledger from anon, authenticated');
    expect(sql).toContain('revoke insert, update, delete on public.audit_log from anon, authenticated');
  });

  it('usa chave única de idempotência no ledger', () => {
    expect(sql).toContain('create unique index ledger_idempotency_idx on public.ledger(type, ref_id, currency)');
  });

  it('não permite escrita direta de produtos com a chave anon/authenticated', () => {
    expect(sql).toContain('revoke insert, update, delete on public.products from anon, authenticated');
  });

  it('restringe escritas diretas da service role em saques e configurações', () => {
    expect(sql).toContain('revoke insert, update, delete on public.withdrawal_requests from service_role');
    expect(sql).toContain('revoke insert, update, delete on public.platform_settings from service_role');
  });

  it('não permite ao browser associar uma conta Connect arbitrária', () => {
    expect(sql).toContain('revoke all on function public.link_stripe_account(text) from public, anon, authenticated');
    expect(sql).toContain('grant execute on function public.link_stripe_account_for_user(uuid, text) to service_role');
  });

  it('persiste o estado intermédio approved antes da transferência', () => {
    const fn = sql.slice(sql.lastIndexOf('create or replace function public.begin_withdrawal_approval'));
    expect(fn).toContain("set status = 'approved'");
    expect(fn).toContain("request_row.status = 'approved'");
    expect(fn).toContain("request_row.status <> 'pending'");
  });

  it('credita venda e ledger na mesma função transacional', () => {
    expect(sql).toContain('create or replace function public.record_paid_checkout');
    expect(sql).toContain("grant execute on function public.record_paid_checkout(uuid, uuid, text, text, integer, integer, text, text, text, integer)\n  to service_role");
  });
});
