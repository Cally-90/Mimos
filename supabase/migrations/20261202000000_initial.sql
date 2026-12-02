-- Mimos: schema inicial. Executar no SQL Editor do Supabase ou com `supabase db push`.
create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null,
  stripe_account_id text unique,
  stripe_status text not null default 'pending' check (stripe_status in ('pending', 'active', 'restricted')),
  charges_enabled boolean not null default false,
  payouts_enabled boolean not null default false,
  role text not null default 'user' check (role in ('user', 'admin')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  phone text,
  country text,
  store_name text,
  avatar_url text,
  notification_sales boolean not null default true,
  notification_withdrawals boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  image_url text,
  amount integer not null check (amount > 0),
  currency text not null default 'eur' check (currency ~ '^[a-z]{3}$'),
  stripe_product_id text not null,
  stripe_price_id text not null,
  stripe_payment_link_id text not null unique,
  payment_link_url text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  owner_id uuid not null references public.profiles(id) on delete restrict,
  stripe_session_id text not null unique,
  stripe_payment_intent_id text,
  amount integer not null check (amount >= 0),
  platform_fee integer not null default 0 check (platform_fee >= 0),
  amount_refunded integer not null default 0 check (amount_refunded >= 0),
  currency text not null check (currency ~ '^[a-z]{3}$'),
  customer_email text,
  status text not null check (status in ('pending', 'paid', 'expired', 'failed', 'partially_refunded', 'refunded')),
  created_at timestamptz not null default now()
);

create table public.stripe_events (
  id text primary key,
  type text not null,
  processed_at timestamptz not null default now()
);

create table public.ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  type text not null check (type in ('sale_credit', 'withdrawal_hold', 'withdrawal_paid', 'withdrawal_rejected', 'refund_debit', 'adjustment')),
  amount integer not null,
  currency text not null default 'eur' check (currency ~ '^[a-z]{3}$'),
  ref_id text,
  available_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create unique index ledger_idempotency_idx on public.ledger(type, ref_id, currency);
-- ref_id NULL continua a permitir múltiplos ajustes manuais (NULLs são distintos no Postgres).

create table public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  amount integer not null check (amount > 0),
  currency text not null default 'eur' check (currency ~ '^[a-z]{3}$'),
  status text not null default 'pending' check (status in ('pending', 'approved', 'paid', 'rejected', 'failed', 'cancelled')),
  reviewed_by uuid references public.profiles(id),
  reason text,
  stripe_transfer_id text unique,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  admin_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  ip text,
  created_at timestamptz not null default now()
);

create table public.platform_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id)
);

create table public.rate_limits (
  key text primary key,
  window_start timestamptz not null,
  count integer not null default 0
);

create index profiles_role_idx on public.profiles(role);
create index products_owner_id_idx on public.products(owner_id);
create index products_created_at_idx on public.products(created_at desc);
create index sales_owner_id_idx on public.sales(owner_id);
create index sales_product_id_idx on public.sales(product_id);
create index sales_created_at_idx on public.sales(created_at desc);
create index sales_payment_intent_idx on public.sales(stripe_payment_intent_id);
create index ledger_user_id_idx on public.ledger(user_id, created_at desc);
create index ledger_available_idx on public.ledger(user_id, currency, available_at);
create index withdrawals_user_id_idx on public.withdrawal_requests(user_id, created_at desc);
create index withdrawals_status_idx on public.withdrawal_requests(status, created_at);
create index audit_created_at_idx on public.audit_log(created_at desc);

insert into public.platform_settings(key, value) values
  ('commission_percent', '10'::jsonb),
  ('hold_days', '7'::jsonb),
  ('min_withdrawal', '1000'::jsonb),
  ('max_withdrawal', '500000'::jsonb),
  ('max_daily_withdrawals', '3'::jsonb),
  ('meta_volume', '1000000'::jsonb),
  ('admin_withdrawal_alert', '100000'::jsonb)
on conflict (key) do nothing;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select exists (
  select 1 from public.profiles
  where id = (select auth.uid()) and role = 'admin' and status = 'active'
) $$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.sales enable row level security;
alter table public.stripe_events enable row level security;
alter table public.ledger enable row level security;
alter table public.withdrawal_requests enable row level security;
alter table public.audit_log enable row level security;
alter table public.platform_settings enable row level security;
alter table public.rate_limits enable row level security;

create policy profiles_select_own on public.profiles for select to authenticated
  using ((select auth.uid()) = id or public.is_admin());
create policy profiles_update_own on public.profiles for update to authenticated
  using ((select auth.uid()) = id and status = 'active')
  with check ((select auth.uid()) = id and status = 'active');

create policy products_select_own on public.products for select to authenticated
  using ((select auth.uid()) = owner_id or public.is_admin());
create policy products_insert_own on public.products for insert to authenticated
  with check (
    (select auth.uid()) = owner_id
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.status = 'active')
  );
create policy products_update_own on public.products for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy products_delete_own on public.products for delete to authenticated
  using ((select auth.uid()) = owner_id);

create policy sales_select_own on public.sales for select to authenticated
  using ((select auth.uid()) = owner_id or public.is_admin());
create policy ledger_select_own on public.ledger for select to authenticated
  using ((select auth.uid()) = user_id or public.is_admin());
create policy withdrawals_select_own on public.withdrawal_requests for select to authenticated
  using ((select auth.uid()) = user_id or public.is_admin());
create policy events_admin_select on public.stripe_events for select to authenticated
  using (public.is_admin());
create policy audit_admin_select on public.audit_log for select to authenticated
  using (public.is_admin());
create policy settings_read on public.platform_settings for select to authenticated
  using (true);

revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, phone, country, store_name, avatar_url, notification_sales, notification_withdrawals)
  on public.profiles to authenticated;
revoke insert, update, delete on public.sales from anon, authenticated;
revoke insert, update, delete on public.ledger from anon, authenticated;
revoke update, delete on public.ledger from service_role;
revoke insert, update, delete on public.withdrawal_requests from anon, authenticated;
revoke insert, update, delete on public.audit_log from anon, authenticated;
revoke update, delete on public.audit_log from service_role;
revoke insert, update, delete on public.platform_settings from anon, authenticated;
revoke all on public.rate_limits from anon, authenticated;

create or replace function public.link_stripe_account(p_account_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated'; end if;
  if p_account_id !~ '^acct_[A-Za-z0-9_]+$' then raise exception 'invalid_stripe_account'; end if;
  update public.profiles
    set stripe_account_id = p_account_id,
        stripe_status = 'pending',
        charges_enabled = false,
        payouts_enabled = false
    where id = (select auth.uid()) and status = 'active';
  if not found then raise exception 'profile_not_available'; end if;
end;
$$;

create or replace function public.get_wallet_summary(p_user_id uuid default null)
returns table(currency text, available bigint, held bigint, pending_withdrawals bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  target_user uuid := coalesce(p_user_id, (select auth.uid()));
begin
  if target_user is null then raise exception 'not_authenticated'; end if;
  if target_user <> (select auth.uid()) and not public.is_admin() then raise exception 'forbidden'; end if;

  return query
  with entries as (
    select l.currency, l.amount, l.available_at, l.type
    from public.ledger l where l.user_id = target_user
  ), grouped as (
    select e.currency,
      coalesce(sum(e.amount) filter (where e.available_at <= now()), 0)::bigint as available,
      coalesce(sum(e.amount) filter (where e.type = 'sale_credit' and e.available_at > now()), 0)::bigint as held
    from entries e group by e.currency
  ), pending as (
    select w.currency, coalesce(sum(w.amount), 0)::bigint as amount
    from public.withdrawal_requests w
    where w.user_id = target_user and w.status = 'pending'
    group by w.currency
  )
  select g.currency, g.available, g.held, coalesce(p.amount, 0)::bigint
  from grouped g left join pending p on p.currency = g.currency;
end;
$$;

create or replace function public.create_withdrawal_request(
  p_amount integer,
  p_currency text,
  p_min integer,
  p_max integer,
  p_daily_limit integer
)
returns public.withdrawal_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  profile_row public.profiles;
  available_amount bigint;
  daily_count integer;
  request_row public.withdrawal_requests;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount'; end if;
  if p_amount < p_min then raise exception 'below_minimum'; end if;
  if p_amount > p_max then raise exception 'above_maximum'; end if;
  if p_currency !~ '^[a-z]{3}$' then raise exception 'invalid_currency'; end if;

  select * into profile_row from public.profiles where id = uid for update;
  if not found or profile_row.status <> 'active' then raise exception 'account_unavailable'; end if;
  if not profile_row.payouts_enabled or profile_row.stripe_account_id is null then
    raise exception 'payouts_not_enabled';
  end if;

  if exists (select 1 from public.withdrawal_requests where user_id = uid and status = 'pending') then
    raise exception 'pending_withdrawal_exists';
  end if;

  select count(*) into daily_count from public.withdrawal_requests
    where user_id = uid and created_at >= date_trunc('day', now());
  if daily_count >= p_daily_limit then raise exception 'daily_limit_reached'; end if;

  select coalesce(sum(amount), 0) into available_amount
    from public.ledger
    where user_id = uid and currency = p_currency and available_at <= now();

  if available_amount < p_amount then raise exception 'insufficient_balance'; end if;

  insert into public.withdrawal_requests(user_id, amount, currency)
    values (uid, p_amount, p_currency) returning * into request_row;

  insert into public.ledger(user_id, type, amount, currency, ref_id)
    values (uid, 'withdrawal_hold', -p_amount, p_currency, request_row.id::text);

  return request_row;
end;
$$;

create or replace function public.cancel_withdrawal_request(p_request_id uuid)
returns public.withdrawal_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  request_row public.withdrawal_requests;
begin
  select * into request_row from public.withdrawal_requests
    where id = p_request_id and user_id = uid for update;
  if not found then raise exception 'not_found'; end if;
  if request_row.status <> 'pending' then raise exception 'not_pending'; end if;

  update public.withdrawal_requests
    set status = 'cancelled', reason = 'Cancelado pelo cliente', reviewed_at = now()
    where id = p_request_id returning * into request_row;

  insert into public.ledger(user_id, type, amount, currency, ref_id)
    values (uid, 'withdrawal_rejected', request_row.amount, request_row.currency, request_row.id::text);

  return request_row;
end;
$$;

create or replace function public.complete_withdrawal_paid(
  p_request_id uuid,
  p_transfer_id text,
  p_ip text default null
)
returns public.withdrawal_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_row public.withdrawal_requests;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_transfer_id !~ '^tr_[A-Za-z0-9_]+$' then raise exception 'invalid_transfer'; end if;

  select * into request_row from public.withdrawal_requests where id = p_request_id for update;
  if not found then raise exception 'not_found'; end if;

  if request_row.status = 'paid' and request_row.stripe_transfer_id = p_transfer_id then
    return request_row;
  end if;
  if request_row.status <> 'pending' then raise exception 'not_pending'; end if;

  update public.withdrawal_requests
    set status = 'paid', stripe_transfer_id = p_transfer_id,
        reviewed_by = (select auth.uid()), reviewed_at = now(), reason = null
    where id = p_request_id returning * into request_row;

  insert into public.ledger(user_id, type, amount, currency, ref_id)
    values (request_row.user_id, 'withdrawal_paid', 0, request_row.currency, request_row.id::text);

  insert into public.audit_log(admin_id, action, entity_type, entity_id, metadata, ip)
    values ((select auth.uid()), 'withdrawal.approve', 'withdrawal', request_row.id::text,
      jsonb_build_object('amount', request_row.amount, 'currency', request_row.currency, 'transfer_id', p_transfer_id), p_ip);

  return request_row;
end;
$$;

create or replace function public.reject_withdrawal(
  p_request_id uuid,
  p_reason text,
  p_ip text default null
)
returns public.withdrawal_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_row public.withdrawal_requests;
  clean_reason text := left(trim(p_reason), 500);
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if char_length(clean_reason) < 3 then raise exception 'reason_required'; end if;

  select * into request_row from public.withdrawal_requests where id = p_request_id for update;
  if not found then raise exception 'not_found'; end if;
  if request_row.status <> 'pending' then raise exception 'not_pending'; end if;

  update public.withdrawal_requests
    set status = 'rejected', reason = clean_reason,
        reviewed_by = (select auth.uid()), reviewed_at = now()
    where id = p_request_id returning * into request_row;

  insert into public.ledger(user_id, type, amount, currency, ref_id)
    values (request_row.user_id, 'withdrawal_rejected', request_row.amount, request_row.currency, request_row.id::text);

  insert into public.audit_log(admin_id, action, entity_type, entity_id, metadata, ip)
    values ((select auth.uid()), 'withdrawal.reject', 'withdrawal', request_row.id::text,
      jsonb_build_object('amount', request_row.amount, 'reason', clean_reason), p_ip);

  return request_row;
end;
$$;

create or replace function public.admin_set_client_status(
  p_user_id uuid,
  p_status text,
  p_ip text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_status not in ('active', 'suspended') then raise exception 'invalid_status'; end if;
  if p_user_id = (select auth.uid()) then raise exception 'cannot_change_own_status'; end if;

  update public.profiles set status = p_status where id = p_user_id and role = 'user';
  if not found then raise exception 'not_found'; end if;

  insert into public.audit_log(admin_id, action, entity_type, entity_id, metadata, ip)
    values ((select auth.uid()), 'client.' || p_status, 'profile', p_user_id::text, '{}'::jsonb, p_ip);
end;
$$;

create or replace function public.admin_update_setting(
  p_key text,
  p_value jsonb,
  p_ip text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_key not in ('commission_percent', 'hold_days', 'min_withdrawal', 'max_withdrawal',
    'max_daily_withdrawals', 'meta_volume', 'admin_withdrawal_alert') then
    raise exception 'invalid_setting';
  end if;

  insert into public.platform_settings(key, value, updated_at, updated_by)
    values (p_key, p_value, now(), (select auth.uid()))
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by;

  insert into public.audit_log(admin_id, action, entity_type, entity_id, metadata, ip)
    values ((select auth.uid()), 'settings.update', 'platform_setting', p_key,
      jsonb_build_object('value', p_value), p_ip);
end;
$$;

create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  balance bigint;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform 1 from public.profiles where id = uid for update;
  select coalesce(sum(amount), 0) into balance from public.ledger where user_id = uid;
  if balance <> 0 then raise exception 'balance_not_zero'; end if;
  if exists (select 1 from public.withdrawal_requests where user_id = uid and status = 'pending') then
    raise exception 'pending_withdrawals';
  end if;
  delete from auth.users where id = uid;
end;
$$;

create or replace function public.consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_row public.rate_limits;
begin
  if char_length(p_key) < 3 or char_length(p_key) > 300 then return false; end if;
  insert into public.rate_limits(key, window_start, count)
    values (p_key, now(), 1)
  on conflict (key) do update set
    count = case
      when public.rate_limits.window_start <= now() - make_interval(secs => p_window_seconds)
      then 1 else public.rate_limits.count + 1 end,
    window_start = case
      when public.rate_limits.window_start <= now() - make_interval(secs => p_window_seconds)
      then now() else public.rate_limits.window_start end
  returning * into current_row;
  return current_row.count <= p_limit;
end;
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.link_stripe_account(text) from public;
grant execute on function public.link_stripe_account(text) to authenticated;
revoke all on function public.get_wallet_summary(uuid) from public;
grant execute on function public.get_wallet_summary(uuid) to authenticated;
revoke all on function public.create_withdrawal_request(integer, text, integer, integer, integer) from public;
grant execute on function public.create_withdrawal_request(integer, text, integer, integer, integer) to authenticated;
revoke all on function public.cancel_withdrawal_request(uuid) from public;
grant execute on function public.cancel_withdrawal_request(uuid) to authenticated;
revoke all on function public.complete_withdrawal_paid(uuid, text, text) from public;
grant execute on function public.complete_withdrawal_paid(uuid, text, text) to authenticated;
revoke all on function public.reject_withdrawal(uuid, text, text) from public;
grant execute on function public.reject_withdrawal(uuid, text, text) to authenticated;
revoke all on function public.admin_set_client_status(uuid, text, text) from public;
grant execute on function public.admin_set_client_status(uuid, text, text) to authenticated;
revoke all on function public.admin_update_setting(text, jsonb, text) from public;
grant execute on function public.admin_update_setting(text, jsonb, text) to authenticated;
revoke all on function public.delete_own_account() from public;
grant execute on function public.delete_own_account() to authenticated;
revoke all on function public.consume_rate_limit(text, integer, integer) from public;
grant execute on function public.consume_rate_limit(text, integer, integer) to anon, authenticated;

create or replace view public.client_volume
with (security_invoker = true) as
select owner_id as user_id, currency,
  coalesce(sum(amount - amount_refunded) filter (
    where status in ('paid', 'partially_refunded', 'refunded')
  ), 0)::bigint as volume
from public.sales
group by owner_id, currency;

grant select on public.client_volume to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('product-images', 'product-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy storage_public_read on storage.objects for select to public
  using (bucket_id in ('product-images', 'avatars'));
create policy storage_owner_insert on storage.objects for insert to authenticated
  with check (
    bucket_id in ('product-images', 'avatars')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy storage_owner_update on storage.objects for update to authenticated
  using (
    bucket_id in ('product-images', 'avatars')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy storage_owner_delete on storage.objects for delete to authenticated
  using (
    bucket_id in ('product-images', 'avatars')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
-- Processamento atómico e idempotente de reembolsos originados no Stripe.
create or replace function public.process_sale_refund(
  p_sale_id uuid,
  p_charge_id text,
  p_total_refunded integer
)
returns table(refund_delta integer, refund_net integer, sale_status text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  sale_row public.sales;
  delta integer;
  fee_part integer;
  net_part integer;
  new_status text;
begin
  select * into sale_row from public.sales where id = p_sale_id for update;
  if not found then raise exception 'sale_not_found'; end if;
  if p_total_refunded < 0 then raise exception 'invalid_refund'; end if;

  delta := least(sale_row.amount, p_total_refunded) - sale_row.amount_refunded;
  if delta <= 0 then
    return query select 0, 0, sale_row.status;
    return;
  end if;

  fee_part := round((delta::numeric * sale_row.platform_fee) / greatest(sale_row.amount, 1));
  net_part := delta - fee_part;
  new_status := case when sale_row.amount_refunded + delta >= sale_row.amount
    then 'refunded' else 'partially_refunded' end;

  update public.sales
    set amount_refunded = amount_refunded + delta, status = new_status
    where id = p_sale_id;

  insert into public.ledger(user_id, type, amount, currency, ref_id)
    values (sale_row.owner_id, 'refund_debit', -net_part, sale_row.currency,
      sale_row.id::text || ':' || p_charge_id || ':' || p_total_refunded::text)
  on conflict do nothing;

  return query select delta, net_part, new_status;
end;
$$;

revoke all on function public.process_sale_refund(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.process_sale_refund(uuid, text, integer) to service_role;

create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

create or replace function public.dashboard_summary(p_from timestamptz, p_to timestamptz)
returns table(
  gross bigint,
  refunds bigint,
  net bigint,
  sales_count bigint,
  average_ticket bigint,
  conversion numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with filtered as (
    select * from public.sales
    where owner_id = (select auth.uid()) and created_at >= p_from and created_at <= p_to
  ), paid as (
    select * from filtered where status in ('paid', 'partially_refunded', 'refunded')
  ), totals as (
    select
      coalesce(sum(amount), 0)::bigint as gross,
      coalesce(sum(amount_refunded), 0)::bigint as refunds,
      coalesce(sum(
        amount - platform_fee
        - (amount_refunded - round((amount_refunded::numeric * platform_fee) / greatest(amount, 1)))
      ), 0)::bigint as net,
      count(*)::bigint as sales_count
    from paid
  )
  select t.gross, t.refunds, t.net, t.sales_count,
    case when t.sales_count = 0 then 0 else round(t.gross / t.sales_count)::bigint end,
    case when (select count(*) from filtered) = 0 then 0
      else round((t.sales_count::numeric / (select count(*) from filtered)) * 100, 2) end
  from totals t;
$$;

create or replace function public.dashboard_timeseries(
  p_from timestamptz,
  p_to timestamptz,
  p_granularity text default 'day'
)
returns table(bucket timestamptz, gross bigint, net bigint, sales_count bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select date_trunc(
      case when p_granularity in ('day', 'week', 'month') then p_granularity else 'day' end,
      created_at
    ) as bucket,
    coalesce(sum(amount), 0)::bigint as gross,
    coalesce(sum(
      amount - platform_fee
      - (amount_refunded - round((amount_refunded::numeric * platform_fee) / greatest(amount, 1)))
    ), 0)::bigint as net,
    count(*)::bigint as sales_count
  from public.sales
  where owner_id = (select auth.uid())
    and created_at >= p_from and created_at <= p_to
    and status in ('paid', 'partially_refunded', 'refunded')
  group by 1
  order by 1;
$$;

create or replace function public.dashboard_product_breakdown(p_from timestamptz, p_to timestamptz)
returns table(
  product_id uuid,
  product_name text,
  gross bigint,
  sales_count bigint,
  conversion numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with filtered as (
    select s.*, p.name from public.sales s
    join public.products p on p.id = s.product_id
    where s.owner_id = (select auth.uid()) and s.created_at >= p_from and s.created_at <= p_to
  )
  select product_id, name,
    coalesce(sum(amount) filter (where status in ('paid', 'partially_refunded', 'refunded')), 0)::bigint,
    count(*) filter (where status in ('paid', 'partially_refunded', 'refunded'))::bigint,
    case when count(*) = 0 then 0 else round(
      (count(*) filter (where status in ('paid', 'partially_refunded', 'refunded')))::numeric / count(*) * 100,
      2
    ) end
  from filtered group by product_id, name order by 3 desc;
$$;

create or replace function public.admin_overview()
returns table(
  total_volume bigint,
  total_commissions bigint,
  owed_to_clients bigint,
  pending_withdrawals bigint,
  new_clients bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return query select
    (select coalesce(sum(amount - amount_refunded), 0)::bigint from public.sales
      where status in ('paid', 'partially_refunded', 'refunded')),
    (select coalesce(sum(
      platform_fee - round((amount_refunded::numeric * platform_fee) / greatest(amount, 1))
    ), 0)::bigint from public.sales where status in ('paid', 'partially_refunded', 'refunded')),
    (select coalesce(sum(amount), 0)::bigint from public.ledger),
    (select coalesce(sum(amount), 0)::bigint from public.withdrawal_requests where status = 'pending'),
    (select count(*)::bigint from public.profiles where role = 'user' and created_at >= now() - interval '30 days');
end;
$$;

revoke all on function public.dashboard_summary(timestamptz, timestamptz) from public, anon;
grant execute on function public.dashboard_summary(timestamptz, timestamptz) to authenticated;
revoke all on function public.dashboard_timeseries(timestamptz, timestamptz, text) from public, anon;
grant execute on function public.dashboard_timeseries(timestamptz, timestamptz, text) to authenticated;
revoke all on function public.dashboard_product_breakdown(timestamptz, timestamptz) from public, anon;
grant execute on function public.dashboard_product_breakdown(timestamptz, timestamptz) to authenticated;
revoke all on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;

-- Supabase Realtime respeita as políticas RLS de sales.
alter publication supabase_realtime add table public.sales;

-- Liga uma conta Connect apenas depois de o servidor a ter criado/verificado na Stripe.
create or replace function public.link_stripe_account_for_user(p_user_id uuid, p_account_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce((select auth.role()), '') <> 'service_role' then raise exception 'forbidden'; end if;
  if p_account_id !~ '^acct_[A-Za-z0-9_]+$' then raise exception 'invalid_stripe_account'; end if;
  update public.profiles
    set stripe_account_id = p_account_id, stripe_status = 'pending',
        charges_enabled = false, payouts_enabled = false
    where id = p_user_id and status = 'active';
  if not found then raise exception 'profile_not_available'; end if;
end;
$$;

revoke all on function public.link_stripe_account(text) from public, anon, authenticated;
revoke all on function public.link_stripe_account_for_user(uuid, text) from public, anon, authenticated;
grant execute on function public.link_stripe_account_for_user(uuid, text) to service_role;

-- Primeiro bloqueia o saque em `approved`; só depois é feita a transferência Stripe.
create or replace function public.begin_withdrawal_approval(
  p_request_id uuid,
  p_ip text default null
)
returns public.withdrawal_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_row public.withdrawal_requests;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select * into request_row from public.withdrawal_requests where id = p_request_id for update;
  if not found then raise exception 'not_found'; end if;
  if request_row.status = 'approved' then return request_row; end if;
  if request_row.status <> 'pending' then raise exception 'not_pending'; end if;

  update public.withdrawal_requests
    set status = 'approved', reviewed_by = (select auth.uid())
    where id = p_request_id returning * into request_row;

  insert into public.audit_log(admin_id, action, entity_type, entity_id, metadata, ip)
    values ((select auth.uid()), 'withdrawal.approve_started', 'withdrawal', request_row.id::text,
      jsonb_build_object('amount', request_row.amount, 'currency', request_row.currency), p_ip);
  return request_row;
end;
$$;

create or replace function public.complete_withdrawal_paid(
  p_request_id uuid,
  p_transfer_id text,
  p_ip text default null
)
returns public.withdrawal_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_row public.withdrawal_requests;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_transfer_id !~ '^tr_[A-Za-z0-9_]+$' then raise exception 'invalid_transfer'; end if;

  select * into request_row from public.withdrawal_requests where id = p_request_id for update;
  if not found then raise exception 'not_found'; end if;

  if request_row.status = 'paid' and request_row.stripe_transfer_id = p_transfer_id then
    return request_row;
  end if;
  if request_row.status not in ('pending', 'approved') then raise exception 'not_pending'; end if;

  update public.withdrawal_requests
    set status = 'paid', stripe_transfer_id = p_transfer_id,
        reviewed_by = (select auth.uid()), reviewed_at = now(), reason = null
    where id = p_request_id returning * into request_row;

  insert into public.ledger(user_id, type, amount, currency, ref_id)
    values (request_row.user_id, 'withdrawal_paid', 0, request_row.currency, request_row.id::text)
  on conflict do nothing;

  insert into public.audit_log(admin_id, action, entity_type, entity_id, metadata, ip)
    values ((select auth.uid()), 'withdrawal.approve', 'withdrawal', request_row.id::text,
      jsonb_build_object('amount', request_row.amount, 'currency', request_row.currency, 'transfer_id', p_transfer_id), p_ip);

  return request_row;
end;
$$;

revoke all on function public.begin_withdrawal_approval(uuid, text) from public, anon;
grant execute on function public.begin_withdrawal_approval(uuid, text) to authenticated;

-- Eliminação de conta: cada moeda tem de estar individualmente a zero.
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform 1 from public.profiles where id = uid for update;
  if exists (
    select 1 from public.ledger where user_id = uid group by currency having sum(amount) <> 0
  ) then raise exception 'balance_not_zero'; end if;
  if exists (select 1 from public.withdrawal_requests where user_id = uid and status in ('pending', 'approved')) then
    raise exception 'pending_withdrawals';
  end if;
  delete from auth.users where id = uid;
end;
$$;

-- O valor devido inclui os pedidos pendentes, que já foram retirados do disponível.
create or replace function public.admin_overview()
returns table(
  total_volume bigint,
  total_commissions bigint,
  owed_to_clients bigint,
  pending_withdrawals bigint,
  new_clients bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return query select
    (select coalesce(sum(amount - amount_refunded), 0)::bigint from public.sales
      where status in ('paid', 'partially_refunded', 'refunded')),
    (select coalesce(sum(
      platform_fee - round((amount_refunded::numeric * platform_fee) / greatest(amount, 1))
    ), 0)::bigint from public.sales where status in ('paid', 'partially_refunded', 'refunded')),
    (select coalesce(sum(amount), 0)::bigint from public.ledger)
      + (select coalesce(sum(amount), 0)::bigint from public.withdrawal_requests where status = 'pending'),
    (select coalesce(sum(amount), 0)::bigint from public.withdrawal_requests where status = 'pending'),
    (select count(*)::bigint from public.profiles where role = 'user' and created_at >= now() - interval '30 days');
end;
$$;

-- Limpeza probabilística de janelas antigas, sem exigir um cron dedicado.
create or replace function public.consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_row public.rate_limits;
begin
  if char_length(p_key) < 3 or char_length(p_key) > 300 then return false; end if;
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '2 days';
  end if;

  insert into public.rate_limits(key, window_start, count)
    values (p_key, now(), 1)
  on conflict (key) do update set
    count = case
      when public.rate_limits.window_start <= now() - make_interval(secs => p_window_seconds)
      then 1 else public.rate_limits.count + 1 end,
    window_start = case
      when public.rate_limits.window_start <= now() - make_interval(secs => p_window_seconds)
      then now() else public.rate_limits.window_start end
  returning * into current_row;
  return current_row.count <= p_limit;
end;
$$;

-- Inclui também os saques já aprovados, cujo hold continua no ledger até ao pagamento.
create or replace function public.admin_overview()
returns table(
  total_volume bigint,
  total_commissions bigint,
  owed_to_clients bigint,
  pending_withdrawals bigint,
  new_clients bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return query select
    (select coalesce(sum(amount - amount_refunded), 0)::bigint from public.sales
      where status in ('paid', 'partially_refunded', 'refunded')),
    (select coalesce(sum(
      platform_fee - round((amount_refunded::numeric * platform_fee) / greatest(amount, 1))
    ), 0)::bigint from public.sales where status in ('paid', 'partially_refunded', 'refunded')),
    (select coalesce(sum(amount), 0)::bigint from public.ledger)
      + (select coalesce(sum(amount), 0)::bigint from public.withdrawal_requests where status in ('pending', 'approved')),
    (select coalesce(sum(amount), 0)::bigint from public.withdrawal_requests where status = 'pending'),
    (select count(*)::bigint from public.profiles where role = 'user' and created_at >= now() - interval '30 days');
end;
$$;

-- Produtos só são escritos depois de o servidor criar/validar os objetos Stripe.
-- Leitura continua protegida por RLS; escritas diretas com anon/authenticated são revogadas.
revoke insert, update, delete on public.products from anon, authenticated;
drop policy if exists products_insert_own on public.products;
drop policy if exists products_update_own on public.products;
drop policy if exists products_delete_own on public.products;

-- Privilégio mínimo para a chave service role usada no servidor.
revoke insert, delete on public.profiles from service_role;
revoke delete on public.sales from service_role;
revoke update on public.stripe_events from service_role;
revoke insert, update, delete on public.withdrawal_requests from service_role;
revoke insert, update, delete on public.platform_settings from service_role;

-- Preserva o histórico financeiro sem manter a identidade quando uma conta é apagada.
alter table public.sales add column if not exists product_name text;
update public.sales s set product_name = p.name
  from public.products p
  where s.product_id = p.id and s.product_name is null;
alter table public.sales alter column owner_id drop not null;
alter table public.sales alter column product_id drop not null;
alter table public.sales drop constraint if exists sales_owner_id_fkey;
alter table public.sales add constraint sales_owner_id_fkey
  foreign key (owner_id) references public.profiles(id) on delete set null;
alter table public.sales drop constraint if exists sales_product_id_fkey;
alter table public.sales add constraint sales_product_id_fkey
  foreign key (product_id) references public.products(id) on delete set null;

alter table public.ledger alter column user_id drop not null;
alter table public.ledger drop constraint if exists ledger_user_id_fkey;
alter table public.ledger add constraint ledger_user_id_fkey
  foreign key (user_id) references public.profiles(id) on delete set null;

alter table public.withdrawal_requests alter column user_id drop not null;
alter table public.withdrawal_requests drop constraint if exists withdrawal_requests_user_id_fkey;
alter table public.withdrawal_requests add constraint withdrawal_requests_user_id_fkey
  foreign key (user_id) references public.profiles(id) on delete set null;
alter table public.withdrawal_requests drop constraint if exists withdrawal_requests_reviewed_by_fkey;
alter table public.withdrawal_requests add constraint withdrawal_requests_reviewed_by_fkey
  foreign key (reviewed_by) references public.profiles(id) on delete set null;

alter table public.platform_settings drop constraint if exists platform_settings_updated_by_fkey;
alter table public.platform_settings add constraint platform_settings_updated_by_fkey
  foreign key (updated_by) references public.profiles(id) on delete set null;

create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform 1 from public.profiles where id = uid for update;
  if exists (
    select 1 from public.ledger where user_id = uid group by currency having sum(amount) <> 0
  ) then raise exception 'balance_not_zero'; end if;
  if exists (select 1 from public.withdrawal_requests where user_id = uid and status in ('pending', 'approved')) then
    raise exception 'pending_withdrawals';
  end if;

  delete from storage.objects
    where bucket_id in ('product-images', 'avatars')
      and (storage.foldername(name))[1] = uid::text;
  delete from auth.users where id = uid;
end;
$$;

create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform 1 from public.profiles where id = uid for update;
  if exists (
    select 1 from public.ledger where user_id = uid group by currency having sum(amount) <> 0
  ) then raise exception 'balance_not_zero'; end if;
  if exists (select 1 from public.withdrawal_requests where user_id = uid and status in ('pending', 'approved')) then
    raise exception 'pending_withdrawals';
  end if;
  delete from auth.users where id = uid;
end;
$$;

alter table public.profiles
  add constraint profiles_full_name_length check (char_length(full_name) <= 120),
  add constraint profiles_phone_length check (phone is null or char_length(phone) <= 30),
  add constraint profiles_country_format check (country is null or country ~ '^[A-Z]{2}$'),
  add constraint profiles_store_name_length check (store_name is null or char_length(store_name) <= 120),
  add constraint profiles_avatar_url_length check (avatar_url is null or char_length(avatar_url) <= 2000);

create or replace function public.admin_update_settings(p_settings jsonb, p_ip text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  setting_key text;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if jsonb_typeof(p_settings) <> 'object' then raise exception 'invalid_settings'; end if;
  for setting_key in select jsonb_object_keys(p_settings) loop
    perform public.admin_update_setting(setting_key, p_settings -> setting_key, p_ip);
  end loop;
end;
$$;

revoke all on function public.admin_update_settings(jsonb, text) from public, anon;
grant execute on function public.admin_update_settings(jsonb, text) to authenticated;


-- Os limites do saque são lidos da configuração persistida. Os parâmetros p_min/p_max/
-- p_daily_limit mantêm compatibilidade de assinatura, mas nunca são confiados.
create or replace function public.create_withdrawal_request(
  p_amount integer,
  p_currency text,
  p_min integer,
  p_max integer,
  p_daily_limit integer
)
returns public.withdrawal_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  profile_row public.profiles;
  available_amount bigint;
  daily_count integer;
  request_row public.withdrawal_requests;
  min_amount integer;
  max_amount integer;
  daily_limit integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount'; end if;
  if p_currency !~ '^[a-z]{3}$' then raise exception 'invalid_currency'; end if;

  select coalesce((select (value #>> '{}')::integer from public.platform_settings where key = 'min_withdrawal'), 1000),
         coalesce((select (value #>> '{}')::integer from public.platform_settings where key = 'max_withdrawal'), 500000),
         coalesce((select (value #>> '{}')::integer from public.platform_settings where key = 'max_daily_withdrawals'), 3)
    into min_amount, max_amount, daily_limit;
  if p_amount < min_amount then raise exception 'below_minimum'; end if;
  if p_amount > max_amount then raise exception 'above_maximum'; end if;

  select * into profile_row from public.profiles where id = uid for update;
  if not found or profile_row.status <> 'active' then raise exception 'account_unavailable'; end if;
  if not profile_row.payouts_enabled or profile_row.stripe_account_id is null then
    raise exception 'payouts_not_enabled';
  end if;

  if exists (select 1 from public.withdrawal_requests where user_id = uid and status in ('pending', 'approved')) then
    raise exception 'pending_withdrawal_exists';
  end if;

  select count(*) into daily_count from public.withdrawal_requests
    where user_id = uid and created_at >= date_trunc('day', now());
  if daily_count >= daily_limit then raise exception 'daily_limit_reached'; end if;

  select coalesce(sum(amount), 0) into available_amount
    from public.ledger
    where user_id = uid and currency = p_currency and available_at <= now();
  if available_amount < p_amount then raise exception 'insufficient_balance'; end if;

  insert into public.withdrawal_requests(user_id, amount, currency)
    values (uid, p_amount, p_currency) returning * into request_row;
  insert into public.ledger(user_id, type, amount, currency, ref_id)
    values (uid, 'withdrawal_hold', -p_amount, p_currency, request_row.id::text);
  return request_row;
end;
$$;

-- Pedidos aprovados continuam a aguardar transferência e contam como pendentes.
create or replace function public.get_wallet_summary(p_user_id uuid default null)
returns table(currency text, available bigint, held bigint, pending_withdrawals bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  target_user uuid := coalesce(p_user_id, (select auth.uid()));
begin
  if target_user is null then raise exception 'not_authenticated'; end if;
  if target_user <> (select auth.uid()) and not public.is_admin() then raise exception 'forbidden'; end if;

  return query
  with entries as (
    select l.currency, l.amount, l.available_at, l.type
    from public.ledger l where l.user_id = target_user
  ), grouped as (
    select e.currency,
      coalesce(sum(e.amount) filter (where e.available_at <= now()), 0)::bigint as available,
      coalesce(sum(e.amount) filter (where e.type = 'sale_credit' and e.available_at > now()), 0)::bigint as held
    from entries e group by e.currency
  ), pending as (
    select w.currency, coalesce(sum(w.amount), 0)::bigint as amount
    from public.withdrawal_requests w
    where w.user_id = target_user and w.status in ('pending', 'approved')
    group by w.currency
  )
  select g.currency, g.available, g.held, coalesce(p.amount, 0)::bigint
  from grouped g left join pending p on p.currency = g.currency;
end;
$$;

-- Crédito de venda + ledger na mesma transação, preservando reembolsos já registados.
create or replace function public.record_paid_checkout(
  p_product_id uuid,
  p_owner_id uuid,
  p_session_id text,
  p_payment_intent_id text,
  p_amount integer,
  p_platform_fee integer,
  p_currency text,
  p_customer_email text,
  p_product_name text,
  p_hold_days integer
)
returns table(sale_id uuid, owner_id uuid, amount integer, platform_fee integer, currency text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  sale_row public.sales;
begin
  if p_amount < 0 or p_platform_fee < 0 or p_platform_fee > p_amount then
    raise exception 'invalid_amounts';
  end if;
  if p_hold_days < 0 or p_hold_days > 365 then raise exception 'invalid_hold'; end if;

  insert into public.sales(
    product_id, owner_id, stripe_session_id, stripe_payment_intent_id,
    amount, platform_fee, currency, customer_email, product_name, status
  ) values (
    p_product_id, p_owner_id, p_session_id, p_payment_intent_id,
    p_amount, p_platform_fee, p_currency, p_customer_email, p_product_name, 'paid'
  )
  on conflict (stripe_session_id) do update set
    product_id = excluded.product_id,
    owner_id = excluded.owner_id,
    stripe_payment_intent_id = coalesce(excluded.stripe_payment_intent_id, public.sales.stripe_payment_intent_id),
    amount = excluded.amount,
    platform_fee = excluded.platform_fee,
    currency = excluded.currency,
    customer_email = coalesce(excluded.customer_email, public.sales.customer_email),
    product_name = coalesce(excluded.product_name, public.sales.product_name),
    status = case when public.sales.status in ('partially_refunded', 'refunded')
      then public.sales.status else 'paid' end
  returning * into sale_row;

  insert into public.ledger(user_id, type, amount, currency, ref_id, available_at)
    values (
      sale_row.owner_id, 'sale_credit', sale_row.amount - sale_row.platform_fee,
      sale_row.currency, sale_row.id::text,
      now() + make_interval(days => p_hold_days)
    )
  on conflict do nothing;

  return query select sale_row.id, sale_row.owner_id, sale_row.amount,
    sale_row.platform_fee, sale_row.currency;
end;
$$;

revoke all on function public.record_paid_checkout(uuid, uuid, text, text, integer, integer, text, text, text, integer)
  from public, anon, authenticated;
grant execute on function public.record_paid_checkout(uuid, uuid, text, text, integer, integer, text, text, text, integer)
  to service_role;

-- Rate limiting: o browser não pode escolher limites/janelas ao chamar o RPC.
-- Os argumentos p_limit/p_window_seconds ficam apenas por compatibilidade.
create or replace function public.consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_row public.rate_limits;
  action_name text := split_part(p_key, ':', 1);
  effective_limit integer;
  effective_window integer;
begin
  if char_length(p_key) < 3 or char_length(p_key) > 300 then return false; end if;

  effective_limit := case action_name
    when 'auth-login' then 10
    when 'auth-register' then 5
    when 'auth-google' then 10
    when 'auth-forgot' then 5
    when 'auth-reset' then 5
    when 'auth-change-password' then 5
    when 'stripe-connect' then 5
    when 'product-create' then 20
    when 'product-link-replace' then 20
    when 'upload' then 30
    when 'email-change' then 3
    when 'withdrawal-create' then 10
    when 'admin-withdrawal-review' then 60
    else 10
  end;
  effective_window := case action_name
    when 'auth-login' then 900
    when 'auth-register' then 900
    when 'auth-google' then 900
    when 'auth-forgot' then 900
    when 'auth-reset' then 900
    when 'auth-change-password' then 900
    when 'stripe-connect' then 900
    else 3600
  end;

  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '2 days';
  end if;

  insert into public.rate_limits(key, window_start, count)
    values (p_key, now(), 1)
  on conflict (key) do update set
    count = case
      when public.rate_limits.window_start <= now() - make_interval(secs => effective_window)
      then 1 else public.rate_limits.count + 1 end,
    window_start = case
      when public.rate_limits.window_start <= now() - make_interval(secs => effective_window)
      then now() else public.rate_limits.window_start end
  returning * into current_row;
  return current_row.count <= effective_limit;
end;
$$;

-- Privilégios explícitos para os roles da API.
-- Os default privileges do projeto não concedem DML em tabelas novas, portanto sem
-- estes GRANTs o PostgREST devolveria "permission denied" mesmo com RLS configurada.
-- A RLS continua a ser a fronteira de autorização: aqui só se concede o necessário.
grant select on public.profiles, public.products, public.sales, public.ledger,
  public.withdrawal_requests, public.stripe_events, public.audit_log,
  public.platform_settings, public.client_volume
  to authenticated;

-- O browser só pode atualizar as colunas de perfil não privilegiadas.
revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name, phone, country, store_name, avatar_url, notification_sales, notification_withdrawals)
  on public.profiles to authenticated;

-- Servidor (service_role): DML mínimo usado pela aplicação.
grant select, update on public.profiles to service_role;
grant select, insert, update, delete on public.products to service_role;
grant select, insert, update on public.sales to service_role;
grant select, insert on public.ledger to service_role;
revoke update, delete on public.ledger from service_role;
grant select on public.withdrawal_requests to service_role;
grant select, insert, delete on public.stripe_events to service_role;
grant select on public.audit_log to service_role;
grant select on public.platform_settings to service_role;
grant select on public.client_volume to service_role;
grant select on public.rate_limits to service_role;

-- Definição autoritativa da eliminação de conta.
-- Remove a conta depois de validar saldo zero e ausência de saques pendentes/aprovados.
-- As vendas, o ledger e os saques permanecem com as associações anonimizadas (ON DELETE SET NULL).
-- Os ficheiros do Storage não são apagados por cascade: o servidor remove-os pela Storage API
-- ANTES de chamar esta função (Supabase bloqueia DELETE direto em storage.objects).
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform 1 from public.profiles where id = uid for update;
  if not found then raise exception 'profile_not_found'; end if;
  if exists (
    select 1 from public.ledger where user_id = uid group by currency having sum(amount) <> 0
  ) then raise exception 'balance_not_zero'; end if;
  if exists (select 1 from public.withdrawal_requests where user_id = uid and status in ('pending', 'approved')) then
    raise exception 'pending_withdrawals';
  end if;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
