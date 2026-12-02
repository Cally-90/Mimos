// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const seller = '11111111-1111-1111-1111-111111111111';
const admin = '22222222-2222-2222-2222-222222222222';
let db: PGlite;

describe('fluxo monetário transacional no Postgres', () => {
  beforeAll(async () => {
    db = new PGlite({ extensions: { pgcrypto } });
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema if not exists auth; create schema if not exists storage;
      create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
      create or replace function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create or replace function auth.role() returns text language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
      create table storage.buckets (
        id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]
      );
      create table storage.objects (
        id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner_id uuid
      );
      create or replace function storage.foldername(name text) returns text[] language sql immutable as
        $$ select string_to_array(name, '/') $$;
      create publication supabase_realtime;
    `);
    const migration = readFileSync(
      path.resolve(__dirname, '../../supabase/migrations/20261202000000_initial.sql'),
      'utf8'
    );
    await db.exec(migration);
    await db.query('insert into auth.users(id, email) values ($1, $2), ($3, $4)', [
      seller, 'seller@test.com', admin, 'admin@test.com'
    ]);
    await db.query(
      "update public.profiles set payouts_enabled=true, charges_enabled=true, stripe_account_id='acct_test' where id=$1",
      [seller]
    );
    await db.query("update public.profiles set role='admin' where id=$1", [admin]);
    await db.query(
      "insert into public.ledger(user_id, type, amount, currency, ref_id) values ($1, 'sale_credit', 10000, 'eur', 'sale-test')",
      [seller]
    );
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [seller]);
  }, 30_000);

  afterAll(async () => { await db.close(); });

  it('rejeita saque acima do saldo', async () => {
    await expect(db.query("select public.create_withdrawal_request(20000, 'eur', 1000, 500000, 3)"))
      .rejects.toThrow('insufficient_balance');
  });

  it('cria hold atómico e rejeita um segundo pedido pendente', async () => {
    const created = await db.query<{ id: string }>(
      "select * from public.create_withdrawal_request(4000, 'eur', 1000, 500000, 3)"
    );
    const requestId = created.rows[0].id;
    expect(requestId).toBeTruthy();

    await expect(db.query("select public.create_withdrawal_request(1000, 'eur', 1000, 500000, 3)"))
      .rejects.toThrow('pending_withdrawal_exists');

    const wallet = await db.query<{ available: number; pending_withdrawals: number }>(
      'select * from public.get_wallet_summary($1)', [seller]
    );
    expect(Number(wallet.rows[0].available)).toBe(6000);
    expect(Number(wallet.rows[0].pending_withdrawals)).toBe(4000);

    const hold = await db.query<{ amount: number }>(
      "select amount from public.ledger where user_id=$1 and type='withdrawal_hold' and ref_id=$2",
      [seller, requestId]
    );
    expect(Number(hold.rows[0].amount)).toBe(-4000);
  });

  it('grava venda e crédito atomicamente e preserva reembolsos em eventos repetidos', async () => {
    const buyerSeller = '77777777-7777-7777-7777-777777777777';
    const productId = '88888888-8888-8888-8888-888888888888';
    await db.query('insert into auth.users(id, email) values ($1, $2)', [buyerSeller, 'atomic@test.com']);
    await db.query(
      "insert into public.products(id, owner_id, name, amount, currency, stripe_product_id, stripe_price_id, stripe_payment_link_id, payment_link_url) values ($1, $2, 'Atómico', 10000, 'eur', 'prod_a', 'price_a', 'plink_a', 'https://buy.stripe.com/a')",
      [productId, buyerSeller]
    );
    const args = [
      productId, buyerSeller, 'cs_atomic', 'pi_atomic', 10000, 1000, 'eur',
      'buyer@test.com', 'Atómico', 7
    ];
    const first = await db.query<{ sale_id: string }>(
      'select * from public.record_paid_checkout($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', args
    );
    const saleId = first.rows[0].sale_id;
    const credit = await db.query<{ amount: number }>(
      "select amount from public.ledger where ref_id=$1 and type='sale_credit'", [saleId]
    );
    expect(Number(credit.rows[0].amount)).toBe(9000);

    await db.query('select * from public.process_sale_refund($1, $2, $3)', [saleId, 'ch_atomic', 10000]);
    await db.query(
      'select * from public.record_paid_checkout($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', args
    );
    const sale = await db.query<{ status: string; amount_refunded: number }>(
      'select status, amount_refunded from public.sales where id=$1', [saleId]
    );
    const credits = await db.query<{ count: number }>(
      "select count(*)::int as count from public.ledger where ref_id=$1 and type='sale_credit'", [saleId]
    );
    expect(sale.rows[0].status).toBe('refunded');
    expect(Number(sale.rows[0].amount_refunded)).toBe(10000);
    expect(credits.rows[0].count).toBe(1);
  });

  it('não confia em limites de saque fornecidos pelo cliente', async () => {
    const other = '66666666-6666-6666-6666-666666666666';
    await db.query('insert into auth.users(id, email) values ($1, $2)', [other, 'limits@test.com']);
    await db.query(
      "update public.profiles set payouts_enabled=true, charges_enabled=true, stripe_account_id='acct_limits' where id=$1",
      [other]
    );
    await db.query(
      "insert into public.ledger(user_id, type, amount, currency, ref_id) values ($1, 'sale_credit', 100000, 'eur', 'limits-sale')",
      [other]
    );
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [other]);
    await expect(db.query(
      "select public.create_withdrawal_request(500, 'eur', 0, 99999999, 1000)"
    )).rejects.toThrow('below_minimum');
    await expect(db.query(
      "select public.create_withdrawal_request(600000, 'eur', 0, 99999999, 1000)"
    )).rejects.toThrow('above_maximum');
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [seller]);
  });

  it('calcula métricas, série e volume no servidor', async () => {
    const productId = '33333333-3333-3333-3333-333333333333';
    await db.query(
      "insert into public.products(id, owner_id, name, amount, currency, stripe_product_id, stripe_price_id, stripe_payment_link_id, payment_link_url) values ($1, $2, 'Produto', 10000, 'eur', 'prod_x', 'price_x', 'plink_x', 'https://buy.stripe.com/x')",
      [productId, seller]
    );
    await db.query(
      "insert into public.sales(product_id, owner_id, stripe_session_id, amount, platform_fee, currency, status) values ($1, $2, 'cs_x', 10000, 1000, 'eur', 'paid')",
      [productId, seller]
    );
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [seller]);
    const summary = await db.query<{ gross: number; net: number; sales_count: number }>(
      "select * from public.dashboard_summary(now() - interval '1 day', now() + interval '1 day')"
    );
    const volume = await db.query<{ volume: number }>(
      'select * from public.client_volume where user_id=$1', [seller]
    );
    expect(Number(summary.rows[0].gross)).toBe(10000);
    expect(Number(summary.rows[0].net)).toBe(9000);
    expect(Number(summary.rows[0].sales_count)).toBe(1);
    expect(Number(volume.rows[0].volume)).toBe(10000);
  });

  it('aprovação repetida não duplica withdrawal_paid e regista auditoria', async () => {
    const request = await db.query<{ id: string }>(
      "select id from public.withdrawal_requests where user_id=$1 and status='pending' limit 1", [seller]
    );
    const requestId = request.rows[0].id;
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [admin]);
    const approved = await db.query<{ status: string }>(
      'select * from public.begin_withdrawal_approval($1)', [requestId]
    );
    expect(approved.rows[0].status).toBe('approved');
    const approvedAgain = await db.query<{ status: string }>(
      'select * from public.begin_withdrawal_approval($1)', [requestId]
    );
    expect(approvedAgain.rows[0].status).toBe('approved');
    await db.query("select public.complete_withdrawal_paid($1, 'tr_test123')", [requestId]);
    const repeated = await db.query<{ status: string }>(
      "select * from public.complete_withdrawal_paid($1, 'tr_test123')", [requestId]
    );
    expect(repeated.rows[0].status).toBe('paid');

    const ledger = await db.query<{ count: number }>(
      "select count(*)::int as count from public.ledger where type='withdrawal_paid' and ref_id=$1", [requestId]
    );
    const audit = await db.query<{ count: number }>(
      'select count(*)::int as count from public.audit_log where entity_id=$1', [requestId]
    );
    expect(ledger.rows[0].count).toBe(1);
    expect(audit.rows[0].count).toBeGreaterThanOrEqual(2);
  });

  it('não permite ao cliente escolher o limite ou a janela do rate limit', async () => {
    const key = `auth-login:${'a'.repeat(64)}`;
    const results: boolean[] = [];
    for (let index = 0; index < 11; index += 1) {
      const result = await db.query<{ allowed: boolean }>(
        'select public.consume_rate_limit($1, 1, -100) as allowed', [key]
      );
      results.push(result.rows[0].allowed);
    }
    expect(results.slice(0, 10).every(Boolean)).toBe(true);
    expect(results[10]).toBe(false);
  });

  it('apaga a identidade e preserva vendas/ledger anonimizados', async () => {
    const deletedUser = '44444444-4444-4444-4444-444444444444';
    const productId = '55555555-5555-5555-5555-555555555555';
    await db.query('insert into auth.users(id, email) values ($1, $2)', [deletedUser, 'delete@test.com']);
    await db.query(
      "insert into public.products(id, owner_id, name, amount, currency, stripe_product_id, stripe_price_id, stripe_payment_link_id, payment_link_url) values ($1, $2, 'Produto apagado', 10000, 'eur', 'prod_d', 'price_d', 'plink_d', 'https://buy.stripe.com/d')",
      [productId, deletedUser]
    );
    await db.query(
      "insert into public.sales(product_id, owner_id, stripe_session_id, amount, platform_fee, currency, status) values ($1, $2, 'cs_delete', 10000, 1000, 'eur', 'paid')",
      [productId, deletedUser]
    );
    await db.query(
      "insert into public.ledger(user_id, type, amount, currency, ref_id) values ($1, 'sale_credit', 9000, 'eur', 'delete-sale'), ($1, 'adjustment', -9000, 'eur', 'delete-adjustment')",
      [deletedUser]
    );
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [deletedUser]);
    await db.query('select public.delete_own_account()');

    const users = await db.query<{ count: number }>('select count(*)::int as count from auth.users where id=$1', [deletedUser]);
    const sales = await db.query<{ owner_id: string | null; product_id: string | null; amount: number }>(
      "select owner_id, product_id, amount from public.sales where stripe_session_id='cs_delete'"
    );
    const ledger = await db.query<{ count: number; total: number }>(
      'select count(*)::int as count, coalesce(sum(amount), 0)::int as total from public.ledger where user_id is null'
    );
    expect(users.rows[0].count).toBe(0);
    expect(sales.rows[0]).toEqual({ owner_id: null, product_id: null, amount: 10000 });
    expect(ledger.rows[0].count).toBeGreaterThanOrEqual(2);
    expect(ledger.rows[0].total).toBe(0);
  });
});

describe('privilégios dos roles da API no Postgres', () => {
  beforeAll(async () => {
    db = new PGlite({ extensions: { pgcrypto } });
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema if not exists auth; create schema if not exists storage;
      create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
      create or replace function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create or replace function auth.role() returns text language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
      create table storage.buckets (
        id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]
      );
      create table storage.objects (
        id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner_id uuid
      );
      create or replace function storage.foldername(name text) returns text[] language sql immutable as
        $$ select string_to_array(name, '/') $$;
      create publication supabase_realtime;
    `);
    const migration = readFileSync(
      path.resolve(__dirname, '../../supabase/migrations/20261202000000_initial.sql'),
      'utf8'
    );
    await db.exec(migration);
  }, 30_000);

  afterAll(async () => { await db.close(); });

  type Privileges = {
    auth_select: boolean; auth_insert: boolean; auth_update: boolean;
    svc_insert: boolean; svc_update: boolean; svc_delete: boolean; anon_select: boolean;
  };

  it('concede leitura autenticada e nenhuma escrita direta de dados financeiros', async () => {
    const { rows } = await db.query<{ relname: string } & Privileges>(`
      select c.relname,
        has_table_privilege('anon', c.oid, 'SELECT') as anon_select,
        has_table_privilege('authenticated', c.oid, 'SELECT') as auth_select,
        has_table_privilege('authenticated', c.oid, 'INSERT') as auth_insert,
        has_table_privilege('authenticated', c.oid, 'UPDATE') as auth_update,
        has_table_privilege('service_role', c.oid, 'INSERT') as svc_insert,
        has_table_privilege('service_role', c.oid, 'UPDATE') as svc_update,
        has_table_privilege('service_role', c.oid, 'DELETE') as svc_delete
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'v')
    `);
    const byName = new Map(rows.map((row) => [row.relname, row]));
    const expected = ['audit_log', 'client_volume', 'ledger', 'platform_settings', 'products',
      'profiles', 'rate_limits', 'sales', 'stripe_events', 'withdrawal_requests'];
    expect([...byName.keys()].sort()).toEqual(expected);

    // rate_limits é interno: nem leitura autenticada é concedida.
    expect(byName.get('rate_limits')?.auth_select).toBe(false);

    for (const name of expected.filter((table) => table !== 'rate_limits')) {
      const row = byName.get(name);
      expect(row?.anon_select, `${name} deve estar fechado a anon`).toBe(false);
      expect(row?.auth_select, `${name} deve ser legível por authenticated`).toBe(true);
      expect(row?.auth_insert, `${name} não pode ter INSERT autenticado direto`).toBe(false);
      expect(row?.auth_update, `${name} não pode ter UPDATE autenticado direto`).toBe(false);
    }

    expect(byName.get('ledger')?.svc_update).toBe(false);
    expect(byName.get('ledger')?.svc_delete).toBe(false);
    expect(byName.get('ledger')?.svc_insert).toBe(true);
    expect(byName.get('audit_log')?.svc_insert).toBe(false);
    expect(byName.get('withdrawal_requests')?.svc_insert).toBe(false);
    expect(byName.get('profiles')?.svc_update).toBe(true);
    expect(byName.get('products')?.svc_insert).toBe(true);
    expect(byName.get('stripe_events')?.svc_insert).toBe(true);
  });

  it('permite ao browser apenas as colunas de perfil não privilegiadas', async () => {
    const { rows } = await db.query<{ column_name: string }>(`
      select column_name from information_schema.column_privileges
      where grantee = 'authenticated' and privilege_type = 'UPDATE' and table_schema = 'public'
        and table_name = 'profiles'
      order by column_name
    `);
    expect(rows.map((row) => row.column_name)).toEqual([
      'avatar_url', 'country', 'full_name', 'notification_sales',
      'notification_withdrawals', 'phone', 'store_name'
    ]);
  });
});
