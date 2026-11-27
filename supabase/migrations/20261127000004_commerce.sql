-- =====================================================================
-- TORQ AI — Etapa 5: planos comerciais, assinaturas e cobranças,
-- administração, área profissional (oficinas), suporte e registros.
-- Execute no Supabase: SQL Editor > New query > cole este arquivo > Run
-- =====================================================================

-- =====================================================================
-- 1. Administradores
-- =====================================================================
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
create policy "admins_read_self" on public.admins for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;

-- =====================================================================
-- 2. Perfis: suspensão de conta (somente administrador altera)
-- =====================================================================
alter table public.profiles
  add column if not exists suspended boolean not null default false,
  add column if not exists suspended_reason text check (suspended_reason is null or char_length(suspended_reason) <= 300);

create policy "profiles_admin_read" on public.profiles for select to authenticated using (public.is_admin());

-- =====================================================================
-- 3. Planos comerciais: TORQ FREE, PLUS, PRO, BUSINESS
-- =====================================================================
alter table public.plans rename column price_usd to price_monthly_usd;
alter table public.plans
  add column if not exists price_yearly_usd numeric(10, 2) not null default 0,
  add column if not exists allow_workshop boolean not null default false,
  add column if not exists max_team_members integer not null default 1 check (max_team_members between 1 and 100),
  add column if not exists description text not null default '';

-- Valores iniciais SUGERIDOS: o administrador ajusta preços e limites no painel.
insert into public.plans (id, name, price_monthly_usd, price_yearly_usd, monthly_queries, max_vehicles, allow_media, allow_reports, allow_workshop, max_team_members, sort_order, description) values
  ('plus',     'TORQ PLUS',     7.90,  79.00,  150,  5,    true, true, false, 1, 2, 'Para motoristas que cuidam do próprio veículo'),
  ('pro',      'TORQ PRO',      19.90, 199.00, 600,  null, true, true, true,  1, 3, 'Para mecânicos autônomos'),
  ('business', 'TORQ BUSINESS', 49.90, 499.00, null, null, true, true, true,  5, 4, 'Para oficinas com equipe')
on conflict (id) do nothing;

update public.plans
  set name = 'TORQ FREE', price_monthly_usd = 0, price_yearly_usd = 0, monthly_queries = 10, max_vehicles = 1,
      allow_media = false, allow_reports = false, allow_workshop = false, max_team_members = 1, sort_order = 1,
      description = 'Para conhecer o TORQ AI'
  where id = 'free';

-- Planos antigos (Etapas 2 a 4) passam para os novos
update public.profiles set plan_id = 'plus' where plan_id = 'driver';
update public.profiles set plan_id = 'business' where plan_id = 'workshop';
delete from public.plans where id in ('driver', 'workshop');

create policy "plans_admin_update" on public.plans for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- =====================================================================
-- 4. Assinaturas e cobranças
-- =====================================================================
create type public.subscription_status as enum ('pending', 'active', 'past_due', 'canceled', 'expired');
create type public.billing_interval as enum ('month', 'year');
create type public.payment_status as enum ('pending', 'paid', 'failed', 'refunded', 'canceled');

create table public.billing_settings (
  id integer primary key default 1 check (id = 1),
  payment_instructions text not null default '',
  grace_days integer not null default 7 check (grace_days between 0 and 60),
  renewal_notice_days integer not null default 5 check (renewal_notice_days between 1 and 30),
  updated_at timestamptz not null default now()
);
insert into public.billing_settings (id) values (1) on conflict do nothing;
alter table public.billing_settings enable row level security;
create policy "billing_settings_read" on public.billing_settings for select to authenticated using (true);
create policy "billing_settings_admin_update" on public.billing_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan_id text not null references public.plans (id),
  billing_interval public.billing_interval not null default 'month',
  status public.subscription_status not null default 'pending',
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  canceled_at timestamptz,
  provider text not null default 'manual',
  provider_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index subscriptions_one_current on public.subscriptions (user_id) where status in ('active', 'past_due');
create unique index subscriptions_one_pending on public.subscriptions (user_id) where status = 'pending';
create index subscriptions_status_idx on public.subscriptions (status, current_period_end);
create trigger subscriptions_updated_at before update on public.subscriptions for each row execute function public.set_updated_at();

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid references public.subscriptions (id) on delete set null,
  -- Se a conta for excluída, a cobrança paga continua guardada (obrigação fiscal), sem o vínculo com a conta
  user_id uuid references auth.users (id) on delete set null,
  customer_email text,
  amount numeric(12, 2) not null check (amount >= 0),
  currency text not null default 'USD' check (currency in ('USD', 'PYG', 'BRL')),
  status public.payment_status not null default 'pending',
  kind text not null default 'subscription' check (kind in ('subscription', 'renewal', 'courtesy')),
  method text check (method is null or method in ('transfer', 'qr', 'cash', 'card', 'pix', 'courtesy', 'provider')),
  provider text not null default 'manual',
  provider_ref text,
  reference text check (reference is null or char_length(reference) <= 120),
  period_start timestamptz,
  period_end timestamptz,
  due_at timestamptz,
  paid_at timestamptz,
  notes text check (notes is null or char_length(notes) <= 500),
  recorded_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index payments_user_idx on public.payments (user_id, created_at desc);
create index payments_status_idx on public.payments (status, paid_at);

alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;
create policy "subscriptions_read" on public.subscriptions for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
create policy "payments_read" on public.payments for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
-- Sem políticas de escrita: assinaturas e cobranças só mudam pelas funções abaixo.

-- O plano do perfil sempre reflete a assinatura vigente (ativa ou em atraso dentro da carência).
create or replace function public.sync_profile_plan(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set plan_id = coalesce(
    (select s.plan_id from public.subscriptions s
      where s.user_id = p_user and s.status in ('active', 'past_due')
      order by s.current_period_end desc nulls last limit 1),
    'free')
  where id = p_user;
end;
$$;
revoke execute on function public.sync_profile_plan(uuid) from public, anon, authenticated;

create or replace function public.subscriptions_after_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.sync_profile_plan(new.user_id);
  return new;
end;
$$;
create trigger subscriptions_sync_plan after insert or update on public.subscriptions
  for each row execute function public.subscriptions_after_change();

create or replace function public.plan_price(p_plan text, p_interval public.billing_interval)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_interval = 'year' then price_yearly_usd else price_monthly_usd end
  from public.plans where id = p_plan and active;
$$;

-- ---------- Ações do próprio usuário ----------

-- Pede um plano pago: cria (ou atualiza) a assinatura pendente e a cobrança a pagar.
create or replace function public.subscription_request(p_plan text, p_interval public.billing_interval)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_price numeric;
  v_sub uuid;
  v_grace integer;
begin
  if v_user is null then raise exception 'unauthorized' using errcode = 'P0001'; end if;
  v_price := public.plan_price(p_plan, p_interval);
  if v_price is null or v_price <= 0 then raise exception 'invalid_plan' using errcode = 'P0001'; end if;
  if exists (select 1 from public.subscriptions where user_id = v_user and status in ('active', 'past_due') and plan_id = p_plan and billing_interval = p_interval) then
    raise exception 'already_subscribed' using errcode = 'P0001';
  end if;
  select grace_days into v_grace from public.billing_settings where id = 1;

  select id into v_sub from public.subscriptions where user_id = v_user and status = 'pending';
  if v_sub is null then
    insert into public.subscriptions (user_id, plan_id, billing_interval, status)
    values (v_user, p_plan, p_interval, 'pending') returning id into v_sub;
  else
    update public.subscriptions set plan_id = p_plan, billing_interval = p_interval where id = v_sub;
    update public.payments set status = 'canceled' where subscription_id = v_sub and status = 'pending';
  end if;

  insert into public.payments (subscription_id, user_id, amount, currency, kind, due_at)
  values (v_sub, v_user, v_price, 'USD', 'subscription', now() + make_interval(days => greatest(v_grace, 3)));
  return v_sub;
end;
$$;

-- Cancela: a assinatura ativa termina no fim do período pago; um pedido pendente é cancelado na hora.
create or replace function public.subscription_cancel()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'unauthorized' using errcode = 'P0001'; end if;
  update public.payments set status = 'canceled'
    where user_id = v_user and status = 'pending'
      and subscription_id in (select id from public.subscriptions where user_id = v_user and status = 'pending');
  update public.subscriptions set status = 'canceled', canceled_at = now() where user_id = v_user and status = 'pending';
  update public.subscriptions set cancel_at_period_end = true, canceled_at = now()
    where user_id = v_user and status in ('active', 'past_due');
end;
$$;

create or replace function public.subscription_resume()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'unauthorized' using errcode = 'P0001'; end if;
  update public.subscriptions set cancel_at_period_end = false, canceled_at = null
    where user_id = auth.uid() and status = 'active';
end;
$$;

-- ---------- Ações do administrador ----------

create or replace function public.require_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
end;
$$;

-- Confirma um pagamento: ativa, renova ou reativa a assinatura.
create or replace function public.admin_record_payment(
  p_payment uuid, p_method text, p_reference text default null, p_paid_at timestamptz default now(),
  p_amount numeric default null, p_currency text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments%rowtype;
  v_sub public.subscriptions%rowtype;
  v_step interval;
  v_start timestamptz;
begin
  perform public.require_admin();
  select * into v_pay from public.payments where id = p_payment for update;
  if not found or v_pay.status <> 'pending' then raise exception 'payment_not_pending' using errcode = 'P0001'; end if;
  select * into v_sub from public.subscriptions where id = v_pay.subscription_id for update;
  if not found then raise exception 'subscription_not_found' using errcode = 'P0001'; end if;
  v_step := case when v_sub.billing_interval = 'year' then interval '1 year' else interval '1 month' end;

  if v_sub.status = 'pending' then
    -- Nova assinatura (ou troca de plano): encerra a anterior
    update public.subscriptions set status = 'canceled', canceled_at = now()
      where user_id = v_sub.user_id and status in ('active', 'past_due') and id <> v_sub.id;
    v_start := p_paid_at;
  elsif v_sub.status = 'active' or v_sub.status = 'past_due' then
    -- Renovação: continua do fim do período atual (sem perder dias pagos)
    v_start := coalesce(v_sub.current_period_end, p_paid_at);
  else
    -- Reativação de assinatura vencida ou cancelada
    v_start := p_paid_at;
  end if;

  update public.subscriptions
    set status = 'active', current_period_start = v_start, current_period_end = v_start + v_step,
        cancel_at_period_end = false, canceled_at = null
    where id = v_sub.id;

  update public.payments
    set status = 'paid', method = p_method, reference = p_reference, paid_at = p_paid_at,
        amount = coalesce(p_amount, amount), currency = coalesce(p_currency, currency),
        period_start = v_start, period_end = v_start + v_step, recorded_by = auth.uid()
    where id = p_payment;
end;
$$;

-- Concede um plano (cortesia, parceria, teste com cliente).
create or replace function public.admin_grant_plan(p_user uuid, p_plan text, p_interval public.billing_interval, p_periods integer, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sub uuid;
  v_end timestamptz;
begin
  perform public.require_admin();
  if p_periods < 1 or p_periods > 36 then raise exception 'invalid_periods' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.plans where id = p_plan) then raise exception 'invalid_plan' using errcode = 'P0001'; end if;
  update public.payments set status = 'canceled' where user_id = p_user and status = 'pending';
  update public.subscriptions set status = 'canceled', canceled_at = now()
    where user_id = p_user and status in ('pending', 'active', 'past_due');
  if p_plan = 'free' then return null; end if;
  v_end := now() + (case when p_interval = 'year' then interval '1 year' else interval '1 month' end) * p_periods;
  insert into public.subscriptions (user_id, plan_id, billing_interval, status, current_period_start, current_period_end, provider)
    values (p_user, p_plan, p_interval, 'active', now(), v_end, 'courtesy') returning id into v_sub;
  insert into public.payments (subscription_id, user_id, amount, kind, status, method, period_start, period_end, paid_at, notes, recorded_by)
    values (v_sub, p_user, 0, 'courtesy', 'paid', 'courtesy', now(), v_end, now(), p_note, auth.uid());
  return v_sub;
end;
$$;

create or replace function public.admin_cancel_subscription(p_sub uuid, p_immediate boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  if p_immediate then
    update public.subscriptions set status = 'canceled', canceled_at = now() where id = p_sub;
    update public.payments set status = 'canceled' where subscription_id = p_sub and status = 'pending';
  else
    update public.subscriptions set cancel_at_period_end = true, canceled_at = now() where id = p_sub and status in ('active', 'past_due');
  end if;
end;
$$;

create or replace function public.admin_cancel_payment(p_payment uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  update public.payments set status = 'canceled', recorded_by = auth.uid() where id = p_payment and status = 'pending';
end;
$$;

create or replace function public.admin_set_suspended(p_user uuid, p_suspended boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  if p_user = auth.uid() then raise exception 'cannot_suspend_self' using errcode = 'P0001'; end if;
  update public.profiles set suspended = p_suspended, suspended_reason = case when p_suspended then left(p_reason, 300) else null end
    where id = p_user;
end;
$$;

-- ---------- Rotina diária de cobrança ----------
create or replace function public.billing_run_daily()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_grace integer;
  v_notice integer;
  v_ended integer; v_past_due integer; v_expired integer; v_charges integer; v_stale integer;
begin
  select grace_days, renewal_notice_days into v_grace, v_notice from public.billing_settings where id = 1;

  -- Fim do período com cancelamento agendado: encerra
  with x as (
    update public.subscriptions set status = 'canceled'
    where status in ('active', 'past_due') and cancel_at_period_end and current_period_end <= now() returning 1)
  select count(*) into v_ended from x;

  -- Fim do período sem pagamento: em atraso (mantém o plano durante a carência)
  with x as (
    update public.subscriptions set status = 'past_due'
    where status = 'active' and not cancel_at_period_end and current_period_end <= now() returning 1)
  select count(*) into v_past_due from x;

  -- Carência vencida: bloqueia (volta ao plano gratuito)
  with x as (
    update public.subscriptions set status = 'expired'
    where status = 'past_due' and current_period_end + make_interval(days => v_grace) <= now() returning 1)
  select count(*) into v_expired from x;

  -- Cobrança de renovação alguns dias antes do vencimento
  with x as (
    insert into public.payments (subscription_id, user_id, amount, currency, kind, period_start, due_at)
    select s.id, s.user_id, public.plan_price(s.plan_id, s.billing_interval), 'USD', 'renewal', s.current_period_end, s.current_period_end
    from public.subscriptions s
    where s.status in ('active', 'past_due') and not s.cancel_at_period_end and s.provider = 'manual'
      and s.current_period_end <= now() + make_interval(days => v_notice)
      and coalesce(public.plan_price(s.plan_id, s.billing_interval), 0) > 0
      and not exists (select 1 from public.payments p where p.subscription_id = s.id and p.status = 'pending')
    returning 1)
  select count(*) into v_charges from x;

  -- Pedidos não pagos há mais de 30 dias
  update public.payments set status = 'canceled'
    where status = 'pending' and subscription_id in (select id from public.subscriptions where status = 'pending' and created_at < now() - interval '30 days');
  with x as (
    update public.subscriptions set status = 'canceled', canceled_at = now()
    where status = 'pending' and created_at < now() - interval '30 days' returning 1)
  select count(*) into v_stale from x;

  return jsonb_build_object('ended', v_ended, 'past_due', v_past_due, 'expired', v_expired, 'renewal_charges', v_charges, 'stale_requests', v_stale);
end;
$$;
revoke execute on function public.billing_run_daily() from public, anon, authenticated;

create or replace function public.admin_run_billing()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  return public.billing_run_daily();
end;
$$;

-- =====================================================================
-- 5. Consumo da IA (tokens e áudio)
-- =====================================================================
alter table public.usage_events
  add column if not exists model text,
  add column if not exists input_tokens integer check (input_tokens is null or input_tokens >= 0),
  add column if not exists output_tokens integer check (output_tokens is null or output_tokens >= 0),
  add column if not exists audio_seconds integer check (audio_seconds is null or audio_seconds >= 0);
create index if not exists usage_events_kind_idx on public.usage_events (kind, created_at desc);
alter table public.usage_events drop constraint if exists usage_events_kind_check;
alter table public.usage_events
  add constraint usage_events_kind_check check (kind in ('assistant_reply', 'transcription', 'report', 'diagnosis'));

-- =====================================================================
-- 6. Área profissional: oficinas
-- =====================================================================
create table public.workshops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  legal_id text check (legal_id is null or char_length(legal_id) <= 30),
  phone text check (phone is null or char_length(phone) <= 30),
  email text check (email is null or char_length(email) <= 120),
  address text check (address is null or char_length(address) <= 200),
  city text check (city is null or char_length(city) <= 80),
  country text not null default 'PY' check (country in ('PY', 'BR', 'AR', 'UY', 'BO', 'OTHER')),
  currency text not null default 'PYG' check (currency in ('PYG', 'BRL', 'USD')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id)
);
create trigger workshops_updated_at before update on public.workshops for each row execute function public.set_updated_at();

create type public.workshop_role as enum ('owner', 'staff');
create table public.workshop_members (
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.workshop_role not null default 'staff',
  created_at timestamptz not null default now(),
  primary key (workshop_id, user_id)
);
create index workshop_members_user_idx on public.workshop_members (user_id);

create or replace function public.is_workshop_member(p_workshop uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.workshop_members where workshop_id = p_workshop and user_id = (select auth.uid()));
$$;

-- Escrever exige ser da equipe e o plano do dono permitir a área profissional.
create or replace function public.can_write_workshop(p_workshop uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_workshop_member(p_workshop) and exists (
    select 1 from public.workshops w
    join public.profiles pr on pr.id = w.owner_id
    join public.plans p on p.id = pr.plan_id
    where w.id = p_workshop and p.allow_workshop and not pr.suspended
  );
$$;

create or replace function public.workshop_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles pr join public.plans p on p.id = pr.plan_id
    where pr.id = new.owner_id and p.allow_workshop and not pr.suspended
  ) then
    raise exception 'plan_required' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger workshops_plan_check before insert on public.workshops for each row execute function public.workshop_before_insert();

create or replace function public.workshop_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.workshop_members (workshop_id, user_id, role) values (new.id, new.owner_id, 'owner');
  return new;
end;
$$;
create trigger workshops_add_owner after insert on public.workshops for each row execute function public.workshop_after_insert();

alter table public.workshops enable row level security;
alter table public.workshop_members enable row level security;
create policy "workshops_read" on public.workshops for select to authenticated
  using (owner_id = (select auth.uid()) or public.is_workshop_member(id) or public.is_admin());
create policy "workshops_insert" on public.workshops for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "workshops_update" on public.workshops for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "workshop_members_read" on public.workshop_members for select to authenticated using (public.is_workshop_member(workshop_id));
create policy "workshop_members_delete" on public.workshop_members for delete to authenticated
  using (role = 'staff' and (user_id = (select auth.uid()) or exists (select 1 from public.workshops w where w.id = workshop_id and w.owner_id = (select auth.uid()))));

-- Adiciona alguém já cadastrado no TORQ AI à equipe (somente o dono; respeita o limite do plano).
create or replace function public.workshop_add_member(p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ws uuid;
  v_max integer;
  v_count integer;
  v_user uuid;
begin
  select w.id, p.max_team_members into v_ws, v_max
  from public.workshops w join public.profiles pr on pr.id = w.owner_id join public.plans p on p.id = pr.plan_id
  where w.owner_id = auth.uid();
  if v_ws is null then raise exception 'not_owner' using errcode = 'P0001'; end if;
  select count(*) into v_count from public.workshop_members where workshop_id = v_ws;
  if v_count >= v_max then raise exception 'team_limit' using errcode = 'P0001', hint = v_max::text; end if;
  select id into v_user from auth.users where lower(email) = lower(trim(p_email));
  if v_user is null then raise exception 'user_not_found' using errcode = 'P0001'; end if;
  if exists (select 1 from public.workshop_members where user_id = v_user) then raise exception 'already_member' using errcode = 'P0001'; end if;
  insert into public.workshop_members (workshop_id, user_id, role) values (v_ws, v_user, 'staff');
  return v_user;
end;
$$;

create or replace function public.workshop_team()
returns table (user_id uuid, email text, full_name text, role public.workshop_role, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, u.email::text, pr.full_name, m.role, m.created_at
  from public.workshop_members m
  join auth.users u on u.id = m.user_id
  join public.profiles pr on pr.id = m.user_id
  where m.workshop_id in (select workshop_id from public.workshop_members where user_id = auth.uid())
  order by m.role, m.created_at;
$$;

-- ---------- Clientes, veículos, ordens de serviço, agenda ----------
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  phone text check (phone is null or char_length(phone) <= 30),
  email text check (email is null or char_length(email) <= 120),
  document text check (document is null or char_length(document) <= 30),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index clients_workshop_idx on public.clients (workshop_id, name);
create trigger clients_updated_at before update on public.clients for each row execute function public.set_updated_at();

create table public.shop_vehicles (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  make text not null check (char_length(make) between 1 and 40),
  model text not null check (char_length(model) between 1 and 60),
  year integer check (year is null or year between 1950 and 2100),
  engine text check (engine is null or char_length(engine) <= 40),
  fuel public.fuel_type,
  mileage integer check (mileage is null or mileage between 0 and 3000000),
  plate text check (plate is null or char_length(plate) <= 12),
  vin text check (vin is null or char_length(vin) <= 20),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shop_vehicles_client_idx on public.shop_vehicles (client_id);
create index shop_vehicles_plate_idx on public.shop_vehicles (workshop_id, plate);
create trigger shop_vehicles_updated_at before update on public.shop_vehicles for each row execute function public.set_updated_at();

create type public.order_status as enum ('open', 'in_progress', 'waiting_parts', 'ready', 'delivered', 'canceled');
create table public.service_orders (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  number integer not null,
  client_id uuid not null references public.clients (id) on delete restrict,
  vehicle_id uuid not null references public.shop_vehicles (id) on delete restrict,
  status public.order_status not null default 'open',
  complaint text check (complaint is null or char_length(complaint) <= 2000),
  diagnosis text check (diagnosis is null or char_length(diagnosis) <= 4000),
  notes text check (notes is null or char_length(notes) <= 2000),
  mileage integer check (mileage is null or mileage between 0 and 3000000),
  conversation_id uuid references public.conversations (id) on delete set null,
  total numeric(14, 2) not null default 0,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (workshop_id, number)
);
create index service_orders_workshop_idx on public.service_orders (workshop_id, opened_at desc);
create index service_orders_vehicle_idx on public.service_orders (vehicle_id, opened_at desc);
create trigger service_orders_updated_at before update on public.service_orders for each row execute function public.set_updated_at();

create type public.order_item_kind as enum ('labor', 'part');
create table public.service_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.service_orders (id) on delete cascade,
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  kind public.order_item_kind not null,
  description text not null check (char_length(description) between 1 and 200),
  quantity numeric(10, 2) not null default 1 check (quantity > 0),
  unit_price numeric(14, 2) not null default 0 check (unit_price >= 0),
  created_at timestamptz not null default now()
);
create index service_order_items_order_idx on public.service_order_items (order_id);

create type public.appointment_status as enum ('scheduled', 'confirmed', 'done', 'canceled', 'no_show');
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  client_id uuid references public.clients (id) on delete set null,
  vehicle_id uuid references public.shop_vehicles (id) on delete set null,
  title text not null check (char_length(title) between 1 and 120),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.appointment_status not null default 'scheduled',
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index appointments_workshop_idx on public.appointments (workshop_id, starts_at);
create trigger appointments_updated_at before update on public.appointments for each row execute function public.set_updated_at();

-- Coerência: cliente, veículo, OS e itens precisam ser da mesma oficina
create or replace function public.check_shop_links()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'shop_vehicles' then
    if not exists (select 1 from public.clients where id = new.client_id and workshop_id = new.workshop_id) then
      raise exception 'invalid_link' using errcode = 'P0001';
    end if;
  elsif tg_table_name = 'service_orders' then
    if not exists (select 1 from public.shop_vehicles v where v.id = new.vehicle_id and v.client_id = new.client_id and v.workshop_id = new.workshop_id) then
      raise exception 'invalid_link' using errcode = 'P0001';
    end if;
    if new.conversation_id is not null and not exists (
      select 1 from public.conversations c where c.id = new.conversation_id and c.user_id = auth.uid()
    ) and (tg_op = 'INSERT' or new.conversation_id is distinct from old.conversation_id) then
      raise exception 'invalid_link' using errcode = 'P0001';
    end if;
  elsif tg_table_name = 'service_order_items' then
    if not exists (select 1 from public.service_orders o where o.id = new.order_id and o.workshop_id = new.workshop_id) then
      raise exception 'invalid_link' using errcode = 'P0001';
    end if;
  elsif tg_table_name = 'appointments' then
    if (new.client_id is not null and not exists (select 1 from public.clients where id = new.client_id and workshop_id = new.workshop_id))
       or (new.vehicle_id is not null and not exists (select 1 from public.shop_vehicles where id = new.vehicle_id and workshop_id = new.workshop_id)) then
      raise exception 'invalid_link' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
create trigger shop_vehicles_links before insert or update on public.shop_vehicles for each row execute function public.check_shop_links();
create trigger service_orders_links before insert or update on public.service_orders for each row execute function public.check_shop_links();
create trigger service_order_items_links before insert or update on public.service_order_items for each row execute function public.check_shop_links();
create trigger appointments_links before insert or update on public.appointments for each row execute function public.check_shop_links();

-- Numeração sequencial das OS por oficina
create or replace function public.service_order_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.workshops where id = new.workshop_id for update;
  select coalesce(max(number), 0) + 1 into new.number from public.service_orders where workshop_id = new.workshop_id;
  return new;
end;
$$;
create trigger service_orders_number before insert on public.service_orders for each row execute function public.service_order_number();

-- Data de fechamento conforme o status
create or replace function public.service_order_status()
returns trigger
language plpgsql
as $$
begin
  if new.status in ('delivered', 'canceled') and old.status not in ('delivered', 'canceled') then new.closed_at := now(); end if;
  if new.status not in ('delivered', 'canceled') then new.closed_at := null; end if;
  return new;
end;
$$;
create trigger service_orders_status before update of status on public.service_orders for each row execute function public.service_order_status();

-- Total da OS recalculado a partir dos itens
create or replace function public.service_order_total()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_order uuid := coalesce(new.order_id, old.order_id);
begin
  update public.service_orders
    set total = coalesce((select sum(round(quantity * unit_price, 2)) from public.service_order_items where order_id = v_order), 0)
    where id = v_order;
  return null;
end;
$$;
create trigger service_order_items_total after insert or update or delete on public.service_order_items
  for each row execute function public.service_order_total();

-- Segurança: leitura pela equipe; escrita pela equipe com plano ativo
do $$
declare t text;
begin
  foreach t in array array['clients', 'shop_vehicles', 'service_orders', 'service_order_items', 'appointments'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_workshop_member(workshop_id))', t || '_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.can_write_workshop(workshop_id))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.can_write_workshop(workshop_id)) with check (public.can_write_workshop(workshop_id))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.can_write_workshop(workshop_id))', t || '_delete', t);
  end loop;
end $$;

-- =====================================================================
-- 7. Suporte (formulário de contato)
-- =====================================================================
create type public.ticket_status as enum ('open', 'answered', 'closed');
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  name text not null check (char_length(name) between 2 and 120),
  email text not null check (char_length(email) between 5 and 160),
  topic text not null default 'other' check (topic in ('support', 'billing', 'workshop', 'privacy', 'other')),
  subject text not null check (char_length(subject) between 3 and 160),
  message text not null check (char_length(message) between 10 and 4000),
  status public.ticket_status not null default 'open',
  admin_note text check (admin_note is null or char_length(admin_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index support_tickets_status_idx on public.support_tickets (status, created_at desc);
create trigger support_tickets_updated_at before update on public.support_tickets for each row execute function public.set_updated_at();
alter table public.support_tickets enable row level security;
create policy "tickets_read" on public.support_tickets for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
create policy "tickets_admin_update" on public.support_tickets for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create or replace function public.submit_support_ticket(p_name text, p_email text, p_topic text, p_subject text, p_message text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  if p_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid_email' using errcode = 'P0001'; end if;
  -- Limites contra abuso
  if (select count(*) from public.support_tickets where lower(email) = lower(p_email) and created_at > now() - interval '1 hour') >= 3
     or (select count(*) from public.support_tickets where created_at > now() - interval '1 minute') >= 20 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.support_tickets (user_id, name, email, topic, subject, message)
    values (auth.uid(), trim(p_name), lower(trim(p_email)), coalesce(p_topic, 'other'), trim(p_subject), trim(p_message))
    returning id into v_id;
  return v_id;
end;
$$;
grant execute on function public.submit_support_ticket(text, text, text, text, text) to anon, authenticated;

-- =====================================================================
-- 8. Registros de eventos e erros (para o administrador)
-- =====================================================================
create table public.app_events (
  id bigint generated always as identity primary key,
  level text not null check (level in ('info', 'warn', 'error')),
  source text not null check (char_length(source) <= 80),
  message text not null check (char_length(message) <= 1000),
  context jsonb,
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index app_events_created_idx on public.app_events (created_at desc);
alter table public.app_events enable row level security;
create policy "app_events_insert" on public.app_events for insert to authenticated with check (user_id = (select auth.uid()));
create policy "app_events_admin_read" on public.app_events for select to authenticated using (public.is_admin());

-- =====================================================================
-- 9. Consultas do painel administrativo (somente números agregados;
--    o administrador não lê o conteúdo das conversas dos usuários)
-- =====================================================================
create or replace function public.admin_metrics()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_month timestamptz := date_trunc('month', now());
  v jsonb;
begin
  perform public.require_admin();
  select jsonb_build_object(
    'users_total', (select count(*) from public.profiles),
    'users_new_30d', (select count(*) from public.profiles where created_at > now() - interval '30 days'),
    'drivers', (select count(*) from public.profiles where account_type = 'driver'),
    'mechanics', (select count(*) from public.profiles where account_type = 'mechanic'),
    'suspended', (select count(*) from public.profiles where suspended),
    'workshops', (select count(*) from public.workshops),
    'service_orders_month', (select count(*) from public.service_orders where opened_at >= v_month),
    'conversations_total', (select count(*) from public.conversations),
    'diagnoses_total', (select count(*) from public.conversations where diagnosis is not null),
    'diagnoses_month', (select count(*) from public.conversations where diagnosis_at >= v_month),
    'replies_month', (select count(*) from public.usage_events where kind = 'assistant_reply' and created_at >= v_month),
    'transcriptions_month', (select count(*) from public.usage_events where kind = 'transcription' and created_at >= v_month),
    'reports_month', (select count(*) from public.usage_events where kind = 'report' and created_at >= v_month),
    'diagnosis_runs_month', (select count(*) from public.usage_events where kind = 'diagnosis' and created_at >= v_month),
    'input_tokens_month', (select coalesce(sum(input_tokens), 0) from public.usage_events where created_at >= v_month),
    'output_tokens_month', (select coalesce(sum(output_tokens), 0) from public.usage_events where created_at >= v_month),
    'audio_seconds_month', (select coalesce(sum(audio_seconds), 0) from public.usage_events where created_at >= v_month),
    'photos_stored', (select count(*) from public.attachments where kind = 'image' and expires_at > now()),
    'recordings_stored', (select count(*) from public.attachments where kind = 'audio' and expires_at > now()),
    'subscriptions_by_plan', (select coalesce(jsonb_object_agg(plan_id, n), '{}') from (select plan_id, count(*) n from public.subscriptions where status in ('active', 'past_due') group by plan_id) s),
    'subscriptions_active', (select count(*) from public.subscriptions where status = 'active'),
    'subscriptions_past_due', (select count(*) from public.subscriptions where status = 'past_due'),
    'subscriptions_pending', (select count(*) from public.subscriptions where status = 'pending'),
    'payments_pending', (select count(*) from public.payments where status = 'pending'),
    'revenue_month', (select coalesce(jsonb_object_agg(currency, total), '{}') from (select currency, sum(amount) total from public.payments where status = 'paid' and paid_at >= v_month group by currency) r),
    'revenue_12m', (select coalesce(jsonb_agg(row_to_json(r) order by r.month), '[]') from (
        select to_char(date_trunc('month', paid_at), 'YYYY-MM') as month, currency, sum(amount) as total
        from public.payments where status = 'paid' and paid_at >= date_trunc('month', now()) - interval '11 months'
        group by 1, 2) r),
    'tickets_open', (select count(*) from public.support_tickets where status = 'open'),
    'errors_24h', (select count(*) from public.app_events where level = 'error' and created_at > now() - interval '24 hours')
  ) into v;
  return v;
end;
$$;

create or replace function public.admin_list_users(p_search text default null, p_limit integer default 50, p_offset integer default 0)
returns table (
  id uuid, email text, full_name text, account_type public.account_type, plan_id text, suspended boolean,
  created_at timestamptz, last_sign_in_at timestamptz, subscription_status public.subscription_status,
  period_end timestamptz, replies_month bigint, total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  return query
  with base as (
    select pr.id, u.email::text as email, pr.full_name, pr.account_type, pr.plan_id, pr.suspended, pr.created_at, u.last_sign_in_at
    from public.profiles pr join auth.users u on u.id = pr.id
    where p_search is null or p_search = ''
       or u.email ilike '%' || p_search || '%' or pr.full_name ilike '%' || p_search || '%'
  )
  select b.id, b.email, b.full_name, b.account_type, b.plan_id, b.suspended, b.created_at, b.last_sign_in_at,
    (select s.status from public.subscriptions s where s.user_id = b.id order by s.created_at desc limit 1),
    (select s.current_period_end from public.subscriptions s where s.user_id = b.id and s.status in ('active', 'past_due') limit 1),
    (select count(*) from public.usage_events e where e.user_id = b.id and e.kind = 'assistant_reply' and e.created_at >= date_trunc('month', now())),
    count(*) over ()
  from base b
  order by b.created_at desc
  limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
end;
$$;

create or replace function public.admin_user_detail(p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v jsonb;
begin
  perform public.require_admin();
  select jsonb_build_object(
    'id', pr.id, 'email', u.email, 'full_name', pr.full_name, 'account_type', pr.account_type, 'locale', pr.locale,
    'plan_id', pr.plan_id, 'suspended', pr.suspended, 'suspended_reason', pr.suspended_reason,
    'created_at', pr.created_at, 'last_sign_in_at', u.last_sign_in_at,
    'is_admin', exists (select 1 from public.admins a where a.user_id = pr.id),
    'vehicles', (select count(*) from public.vehicles where user_id = pr.id),
    'conversations', (select count(*) from public.conversations where user_id = pr.id),
    'replies_month', (select count(*) from public.usage_events where user_id = pr.id and kind = 'assistant_reply' and created_at >= date_trunc('month', now())),
    'files', (select count(*) from public.attachments where user_id = pr.id and expires_at > now()),
    'workshop', (select jsonb_build_object('id', w.id, 'name', w.name) from public.workshops w join public.workshop_members m on m.workshop_id = w.id where m.user_id = pr.id limit 1)
  ) into v
  from public.profiles pr join auth.users u on u.id = pr.id
  where pr.id = p_user;
  return v;
end;
$$;

create or replace function public.admin_payments(p_status public.payment_status default null, p_limit integer default 100)
returns table (
  id uuid, user_id uuid, email text, full_name text, plan_id text, billing_interval public.billing_interval,
  amount numeric, currency text, status public.payment_status, kind text, method text, reference text,
  due_at timestamptz, paid_at timestamptz, period_start timestamptz, period_end timestamptz, created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  return query
  select p.id, p.user_id, coalesce(u.email::text, p.customer_email), pr.full_name, s.plan_id, s.billing_interval, p.amount, p.currency, p.status, p.kind,
         p.method, p.reference, p.due_at, p.paid_at, p.period_start, p.period_end, p.created_at
  from public.payments p
  left join auth.users u on u.id = p.user_id
  left join public.profiles pr on pr.id = p.user_id
  left join public.subscriptions s on s.id = p.subscription_id
  where p_status is null or p.status = p_status
  order by p.created_at desc
  limit least(greatest(p_limit, 1), 500);
end;
$$;

create or replace function public.admin_subscriptions(p_status public.subscription_status default null, p_limit integer default 100)
returns table (
  id uuid, user_id uuid, email text, full_name text, plan_id text, billing_interval public.billing_interval,
  status public.subscription_status, current_period_end timestamptz, cancel_at_period_end boolean, provider text, created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  return query
  select s.id, s.user_id, u.email::text, pr.full_name, s.plan_id, s.billing_interval, s.status, s.current_period_end,
         s.cancel_at_period_end, s.provider, s.created_at
  from public.subscriptions s
  join auth.users u on u.id = s.user_id
  join public.profiles pr on pr.id = s.user_id
  where p_status is null or s.status = p_status
  order by s.created_at desc
  limit least(greatest(p_limit, 1), 500);
end;
$$;

-- Funções internas não devem ser chamadas diretamente pela API
revoke execute on function public.subscriptions_after_change() from public, anon, authenticated;

-- ---------- E-mail do pagador guardado na cobrança (para a contabilidade, mesmo após excluir a conta) ----------
create or replace function public.payment_customer_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.customer_email is null and new.user_id is not null then
    select u.email into new.customer_email from auth.users u where u.id = new.user_id;
  end if;
  return new;
end;
$$;
create trigger payments_customer_email before insert on public.payments for each row execute function public.payment_customer_email();

-- ---------- Exclusão da própria conta (direito de eliminação: LGPD art. 18 / Ley 7593/2025) ----------
-- Os arquivos do Storage são removidos antes, pelo servidor, com a sessão do próprio usuário.
-- Apaga auth.users; as tabelas ligadas ao usuário são removidas em cascata.
create or replace function public.delete_my_account(p_confirm text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_confirm is distinct from 'DELETE' then raise exception 'confirmation_required'; end if;
  if exists (select 1 from public.admins where user_id = auth.uid()) then raise exception 'admin_account'; end if;
  -- Cobranças pagas/estornadas ficam guardadas (sem vínculo com a conta); as demais são apagadas
  delete from public.payments where user_id = auth.uid() and status not in ('paid', 'refunded');
  delete from auth.users where id = auth.uid();
end;
$$;
revoke execute on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;

-- ---------- Defesa em profundidade: visitantes (anon) não executam funções de conta/administração ----------
-- (as funções admin_* já recusam quem não é administrador; aqui o acesso nem chega a elas)
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and (p.proname like 'admin\_%' or p.proname in ('require_admin', 'subscription_request', 'subscription_cancel',
           'subscription_resume', 'workshop_add_member', 'workshop_team', 'delete_my_account'))
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;
