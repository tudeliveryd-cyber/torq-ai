-- TORQ AI · 0011 · Segmento TORQ HEAVY (caminhões, carretas, ônibus, diesel, tratores e máquinas pesadas).
-- Uma marca, dois segmentos:
--   · Leves  → START, PRO e BUSINESS (carros, caminhonetes/SUVs e motos);
--   · Pesados → TORQ HEAVY (leves + pesados, uso justo, equipe de até 10).
-- Contas e veículos existentes são preservados: todos começam no segmento Leves.

-- 1) Tipos de veículo: acrescenta carreta e máquina pesada
alter table public.vehicles drop constraint if exists vehicles_category_valid;
alter table public.vehicles add constraint vehicles_category_valid
  check (category in ('car', 'pickup', 'motorcycle', 'truck', 'trailer', 'bus', 'agricultural', 'machinery'));
alter table public.shop_vehicles drop constraint if exists shop_vehicles_category_valid;
alter table public.shop_vehicles add constraint shop_vehicles_category_valid
  check (category in ('car', 'pickup', 'motorcycle', 'truck', 'trailer', 'bus', 'agricultural', 'machinery'));

-- 2) Segmento da conta (definido no cadastro; só o administrador altera depois)
alter table public.profiles add column if not exists segment text not null default 'light';
alter table public.profiles drop constraint if exists profiles_segment_valid;
alter table public.profiles add constraint profiles_segment_valid check (segment in ('light', 'heavy'));

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_locale text := 'pt';
  v_type public.account_type := 'mechanic';
  v_segment text := 'light';
begin
  if meta ->> 'locale' = 'es' then v_locale := 'es'; end if;
  if meta ->> 'account_type' = 'workshop' then v_type := 'workshop'; end if;
  if meta ->> 'segment' = 'heavy' then v_segment := 'heavy'; end if;

  insert into public.profiles (id, full_name, account_type, locale, segment)
  values (new.id, left(coalesce(meta ->> 'full_name', meta ->> 'name', ''), 120), v_type, v_locale, v_segment);
  return new;
end;
$$;

-- 3) Planos: recurso "veículos pesados" e segmento de venda
alter table public.plans add column if not exists allow_heavy boolean not null default false;
alter table public.plans add column if not exists segment text not null default 'light';
alter table public.plans drop constraint if exists plans_segment_valid;
alter table public.plans add constraint plans_segment_valid check (segment in ('light', 'heavy'));

insert into public.plans (id, name, price_monthly_usd, price_yearly_usd, monthly_queries, max_vehicles,
                          allow_media, allow_reports, allow_workshop, allow_heavy, max_team_members,
                          account_types, segment, description, active, sort_order)
values ('heavy', 'TORQ HEAVY', 149.90, 1499, null, null, true, true, true, true, 10,
        array['mechanic', 'workshop'], 'heavy',
        'Para oficinas de caminhões, carretas, ônibus, diesel, tratores e máquinas pesadas.', true, 5)
on conflict (id) do update set allow_heavy = true, segment = 'heavy';

-- 4) Pedido de assinatura: plano do tipo de conta E do segmento da conta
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
  if not exists (
    select 1 from public.plans p join public.profiles pr on pr.id = v_user
    where p.id = p_plan and pr.account_type::text = any (p.account_types)
  ) then
    raise exception 'plan_not_for_account' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.plans p join public.profiles pr on pr.id = v_user
    where p.id = p_plan and p.segment = pr.segment
  ) then
    raise exception 'plan_not_for_segment' using errcode = 'P0001';
  end if;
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

-- 5) Veículo pesado (cadastro ou mudança de tipo) exige plano com veículos pesados
create or replace function public.enforce_heavy_vehicle()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  if new.category not in ('truck', 'trailer', 'bus', 'agricultural', 'machinery') then return new; end if;
  if tg_op = 'UPDATE' and old.category = new.category then return new; end if;

  if tg_table_name = 'shop_vehicles' then
    select w.owner_id into v_owner from public.workshops w where w.id = new.workshop_id;
  else
    v_owner := new.user_id;
  end if;

  if not exists (
    select 1 from public.profiles pr join public.plans p on p.id = pr.plan_id
    where pr.id = v_owner and p.allow_heavy and not pr.suspended
  ) then
    raise exception 'heavy_plan_required' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists vehicles_heavy_check on public.vehicles;
create trigger vehicles_heavy_check before insert or update of category on public.vehicles
  for each row execute function public.enforce_heavy_vehicle();
drop trigger if exists shop_vehicles_heavy_check on public.shop_vehicles;
create trigger shop_vehicles_heavy_check before insert or update of category on public.shop_vehicles
  for each row execute function public.enforce_heavy_vehicle();

-- 6) Administrador muda o segmento de uma conta
create or replace function public.admin_set_segment(p_user uuid, p_segment text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  if p_segment not in ('light', 'heavy') then raise exception 'invalid_segment' using errcode = 'P0001'; end if;
  update public.profiles set segment = p_segment where id = p_user;
end;
$$;
revoke execute on function public.admin_set_segment(uuid, text) from public, anon;
grant execute on function public.admin_set_segment(uuid, text) to authenticated;
