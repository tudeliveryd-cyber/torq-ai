-- Migração 17: nova oferta comercial em dólar (8 planos por especialidade), modalidade semestral,
-- registro da cotação em cada cobrança e contagem por diagnóstico (acompanhamento grátis).
--
-- Não altera assinaturas, pagamentos, renovações nem o histórico. Os planos START, PRO, BUSINESS
-- e HEAVY continuam existindo e renovando com o preço e as regras de hoje; apenas deixam de
-- aparecer na página de preços para novas contratações.

-- Valor novo do tipo de modalidade (fica fora do bloco; o restante usa comparação por texto)
alter type public.billing_interval add value if not exists 'semester';

begin;

-- ---------------------------------------------------------------------
-- 1. Planos: especialidades, preço automático, vitrine e unidade da cota
-- ---------------------------------------------------------------------
alter table public.plans
  add column if not exists specialties text[],
  add column if not exists price_semiannual_usd numeric(10, 2),
  add column if not exists auto_pricing boolean not null default false,
  add column if not exists public_listed boolean not null default true,
  add column if not exists quota_unit text not null default 'reply';
alter table public.plans drop constraint if exists plans_quota_unit_valid;
alter table public.plans add constraint plans_quota_unit_valid check (quota_unit in ('reply', 'diagnosis'));
alter table public.plans drop constraint if exists plans_specialties_valid;
alter table public.plans add constraint plans_specialties_valid check (specialties is null or public.valid_specialties(specialties));

-- Preço automático: semestral = 5,5 mensalidades; anual = 10 mensalidades (dois meses grátis)
create or replace function public.plans_auto_pricing()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.auto_pricing then
    new.price_semiannual_usd := round(new.price_monthly_usd * 5.5, 2);
    new.price_yearly_usd := round(new.price_monthly_usd * 10, 2);
  end if;
  return new;
end;
$$;
drop trigger if exists plans_auto_pricing on public.plans;
create trigger plans_auto_pricing before insert or update on public.plans
  for each row execute function public.plans_auto_pricing();

insert into public.plans (id, name, price_monthly_usd, price_yearly_usd, monthly_queries, max_vehicles, allow_media, allow_reports,
                          allow_workshop, allow_heavy, max_team_members, account_types, segment, description, active, sort_order,
                          specialties, auto_pricing, public_listed, quota_unit)
values
  ('motos',          'TORQ MOTOS',          39,  0, 100, null, true, true, true, false, 1, array['mechanic', 'workshop'], 'light', '', true, 10, array['motos'], true, true, 'diagnosis'),
  ('moto_carro',     'TORQ MOTO + CARRO',   85,  0, 200, null, true, true, true, false, 2, array['mechanic', 'workshop'], 'light', '', true, 11, array['motos', 'carros'], true, true, 'diagnosis'),
  ('carros',         'TORQ CARROS',         70,  0, 200, null, true, true, true, false, 1, array['mechanic', 'workshop'], 'light', '', true, 12, array['carros'], true, true, 'diagnosis'),
  ('caminhoes',      'TORQ CAMINHÕES',      105, 0, 300, null, true, true, true, true,  2, array['mechanic', 'workshop'], 'heavy', '', true, 13, array['caminhoes'], true, true, 'diagnosis'),
  ('multi',          'TORQ MULTI',          110, 0, 350, null, true, true, true, true,  3, array['mechanic', 'workshop'], 'heavy', '', true, 14, array['carros', 'caminhoes'], true, true, 'diagnosis'),
  ('maquinas',       'TORQ MÁQUINAS',       125, 0, 300, null, true, true, true, true,  2, array['mechanic', 'workshop'], 'heavy', '', true, 15, array['maquinas'], true, true, 'diagnosis'),
  ('heavy_plus',     'TORQ HEAVY PLUS',     150, 0, 500, null, true, true, true, true,  4, array['mechanic', 'workshop'], 'heavy', '', true, 16, array['caminhoes', 'maquinas'], true, true, 'diagnosis'),
  ('business_total', 'TORQ BUSINESS TOTAL', 155, 0, 600, null, true, true, true, true,  8, array['mechanic', 'workshop'], 'heavy', '', true, 17, array['motos', 'carros', 'caminhoes', 'maquinas'], true, true, 'diagnosis')
on conflict (id) do nothing;

-- Planos antigos (START, PRO, BUSINESS, HEAVY e qualquer outro criado no painel): saem só da vitrine.
-- Continuam ativos para quem já assina (renovação, painel administrativo).
update public.plans set public_listed = false
  where id not in ('motos', 'moto_carro', 'carros', 'caminhoes', 'multi', 'maquinas', 'heavy_plus', 'business_total');

-- ---------------------------------------------------------------------
-- 2. Preço e duração por modalidade (mensal, semestral, anual)
-- ---------------------------------------------------------------------
create or replace function public.plan_price(p_plan text, p_interval public.billing_interval)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case p_interval::text when 'year' then price_yearly_usd when 'semester' then price_semiannual_usd else price_monthly_usd end
  from public.plans where id = p_plan and active;
$$;

create or replace function public.billing_step(p_interval public.billing_interval)
returns interval
language sql
immutable
set search_path = ''
as $$
  select case p_interval::text when 'year' then interval '1 year' when 'semester' then interval '6 months' else interval '1 month' end;
$$;

-- Confirma um pagamento (igual à versão anterior; a duração passa a respeitar o semestral)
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
  v_step := public.billing_step(v_sub.billing_interval);

  if v_sub.status = 'pending' then
    update public.subscriptions set status = 'canceled', canceled_at = now()
      where user_id = v_sub.user_id and status in ('active', 'past_due') and id <> v_sub.id;
    v_start := p_paid_at;
  elsif v_sub.status = 'active' or v_sub.status = 'past_due' then
    v_start := coalesce(v_sub.current_period_end, p_paid_at);
  else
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
  v_end := now() + public.billing_step(p_interval) * p_periods;
  insert into public.subscriptions (user_id, plan_id, billing_interval, status, current_period_start, current_period_end, provider)
    values (p_user, p_plan, p_interval, 'active', now(), v_end, 'courtesy') returning id into v_sub;
  insert into public.payments (subscription_id, user_id, amount, kind, status, method, period_start, period_end, paid_at, notes, recorded_by)
    values (v_sub, p_user, 0, 'courtesy', 'paid', 'courtesy', now(), v_end, now(), p_note, auth.uid());
  return v_sub;
end;
$$;

-- Pedido de assinatura: só planos da vitrine (ou o mesmo plano que a conta já tem).
-- O segmento só vale para os planos antigos; nos novos, a especialidade é o próprio plano.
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
  v_plan public.plans%rowtype;
begin
  if v_user is null then raise exception 'unauthorized' using errcode = 'P0001'; end if;
  v_price := public.plan_price(p_plan, p_interval);
  if v_price is null or v_price <= 0 then raise exception 'invalid_plan' using errcode = 'P0001'; end if;
  select * into v_plan from public.plans where id = p_plan;
  if not v_plan.public_listed and not exists (
    select 1 from public.subscriptions where user_id = v_user and plan_id = p_plan and status in ('active', 'past_due')
  ) then
    raise exception 'invalid_plan' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.profiles pr where pr.id = v_user and pr.account_type::text = any (v_plan.account_types)
  ) then
    raise exception 'plan_not_for_account' using errcode = 'P0001';
  end if;
  if v_plan.specialties is null and not exists (
    select 1 from public.profiles pr where pr.id = v_user and pr.segment = v_plan.segment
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

-- ---------------------------------------------------------------------
-- 3. Cada cobrança guarda o preço em US$, a cotação usada, o valor em Gs. e a modalidade
--    (cobranças antigas não mudam; as colunas ficam vazias nelas)
-- ---------------------------------------------------------------------
alter table public.payments
  add column if not exists billing_interval public.billing_interval,
  add column if not exists pyg_rate numeric(12, 2),
  add column if not exists amount_pyg numeric(16, 0);

create or replace function public.payments_snapshot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.billing_interval is null then
      select s.billing_interval into new.billing_interval from public.subscriptions s where s.id = new.subscription_id;
    end if;
    if new.pyg_rate is null then
      select b.pyg_per_usd into new.pyg_rate from public.billing_settings b where b.id = 1;
    end if;
  end if;
  if new.pyg_rate is not null and coalesce(new.currency, 'USD') = 'USD' then
    new.amount_pyg := round(new.amount * new.pyg_rate);
  end if;
  return new;
end;
$$;
drop trigger if exists payments_snapshot on public.payments;
create trigger payments_snapshot before insert or update of amount, currency on public.payments
  for each row execute function public.payments_snapshot();

-- ---------------------------------------------------------------------
-- 4. Contagem por diagnóstico: a primeira resposta de uma conversa conta 1; as seguintes são
--    acompanhamento grátis até 20 respostas ou 24 horas (o que vier primeiro). Depois disso,
--    a próxima resposta conta como um diagnóstico novo. Planos antigos: cada resposta conta 1.
-- ---------------------------------------------------------------------
alter table public.usage_events add column if not exists counts_quota boolean not null default true;
create index if not exists usage_events_conv_idx on public.usage_events (conversation_id, created_at desc) where kind = 'assistant_reply';

alter table public.billing_settings
  add column if not exists followup_free_replies integer not null default 20 check (followup_free_replies between 0 and 200),
  add column if not exists followup_window_hours integer not null default 24 check (followup_window_hours between 1 and 720),
  add column if not exists ai_input_usd_per_m numeric(8, 4) not null default 2,
  add column if not exists ai_output_usd_per_m numeric(8, 4) not null default 10,
  add column if not exists ai_estimate_usd_per_diagnosis numeric(8, 4) not null default 0.15;

create or replace function public.usage_begin(p_kind text default 'assistant_reply', p_conversation uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_plan_id text;
  v_cap integer;
  v_unit text;
  v_suspended boolean;
  v_used integer;
  v_minute integer;
  v_last_reply timestamptz;
  v_last_run timestamptz;
  v_anchor timestamptz;
  v_follow integer;
  v_free integer;
  v_hours integer;
  v_counts boolean := true;
  v_id bigint;
begin
  if v_user is null then return jsonb_build_object('ok', false, 'error', 'unauthorized'); end if;
  if p_kind not in ('assistant_reply', 'diagnosis') then return jsonb_build_object('ok', false, 'error', 'unauthorized'); end if;
  perform pg_advisory_xact_lock(hashtextextended('torq-usage:' || v_user::text, 0));

  perform public.billing_refresh_user(v_user);
  delete from public.usage_events where user_id = v_user and pending and created_at < now() - interval '15 minutes';

  select pl.id, pl.monthly_queries, pl.quota_unit, pr.suspended into v_plan_id, v_cap, v_unit, v_suspended
    from public.profiles pr join public.plans pl on pl.id = pr.plan_id
    where pr.id = v_user;
  if not found then return jsonb_build_object('ok', false, 'error', 'unauthorized'); end if;
  if v_suspended then return jsonb_build_object('ok', false, 'error', 'account_suspended'); end if;
  if v_plan_id = 'free' then return jsonb_build_object('ok', false, 'error', 'no_plan'); end if;

  if p_kind = 'assistant_reply' then
    if p_conversation is not null and not exists (select 1 from public.conversations where id = p_conversation and user_id = v_user) then
      return jsonb_build_object('ok', false, 'error', 'unauthorized');
    end if;

    -- Acompanhamento grátis do mesmo diagnóstico (só nos planos que contam por diagnóstico)
    if v_unit = 'diagnosis' and p_conversation is not null then
      select followup_free_replies, followup_window_hours into v_free, v_hours from public.billing_settings where id = 1;
      select max(created_at) into v_anchor from public.usage_events
        where user_id = v_user and conversation_id = p_conversation and kind = 'assistant_reply' and counts_quota;
      if v_anchor is not null and v_anchor > now() - make_interval(hours => coalesce(v_hours, 24)) then
        select count(*) into v_follow from public.usage_events
          where user_id = v_user and conversation_id = p_conversation and kind = 'assistant_reply'
            and not counts_quota and created_at >= v_anchor;
        if v_follow < coalesce(v_free, 20) then v_counts := false; end if;
      end if;
    end if;

    if v_counts then
      select count(*) into v_used from public.usage_events
        where user_id = v_user and kind = 'assistant_reply' and counts_quota
          and created_at >= (select up.period_start from public.usage_period_for(v_user) up);
      if v_used >= coalesce(v_cap, 3000) then return jsonb_build_object('ok', false, 'error', 'limit_reached'); end if;
    end if;

    select count(*) into v_minute from public.usage_events
      where user_id = v_user and kind = 'assistant_reply' and created_at >= now() - interval '1 minute';
    if v_minute >= 8 then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  else
    if p_conversation is null or not exists (select 1 from public.conversations where id = p_conversation and user_id = v_user) then
      return jsonb_build_object('ok', false, 'error', 'unauthorized');
    end if;
    if exists (select 1 from public.usage_events where user_id = v_user and kind = 'diagnosis' and conversation_id = p_conversation and pending) then
      return jsonb_build_object('ok', false, 'error', 'busy');
    end if;
    select count(*) into v_minute from public.usage_events
      where user_id = v_user and kind = 'diagnosis' and created_at >= now() - interval '1 minute';
    if v_minute >= 6 then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
    select max(created_at) filter (where kind = 'assistant_reply' and not pending), max(created_at) filter (where kind = 'diagnosis')
      into v_last_reply, v_last_run
      from public.usage_events where user_id = v_user and conversation_id = p_conversation;
    if v_last_reply is null or (v_last_run is not null and v_last_run >= v_last_reply) then
      return jsonb_build_object('ok', false, 'error', 'no_new_reply');
    end if;
    v_counts := false; -- a ficha do diagnóstico nunca conta na cota
  end if;

  insert into public.usage_events (user_id, kind, conversation_id, pending, counts_quota)
    values (v_user, p_kind, p_conversation, true, v_counts)
    returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'counts', v_counts);
end;
$$;
revoke execute on function public.usage_begin(text, uuid) from public, anon;
grant execute on function public.usage_begin(text, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 5. Veículos: nos planos novos, cada especialidade do plano libera seus tipos de veículo.
--    Planos antigos: regra de antes (pesados só com plano HEAVY). Veículos já cadastrados não mudam.
-- ---------------------------------------------------------------------
create or replace function public.enforce_heavy_vehicle()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_spec text;
  v_specs text[];
  v_heavy boolean;
  v_suspended boolean;
  v_has_plan boolean;
begin
  if tg_op = 'UPDATE' and old.category = new.category then return new; end if;
  v_spec := case new.category
    when 'motorcycle' then 'motos'
    when 'car' then 'carros' when 'pickup' then 'carros'
    when 'truck' then 'caminhoes' when 'bus' then 'caminhoes' when 'trailer' then 'caminhoes'
    else 'maquinas' end;

  if tg_table_name = 'shop_vehicles' then
    select w.owner_id into v_owner from public.workshops w where w.id = new.workshop_id;
  else
    v_owner := new.user_id;
  end if;

  select p.specialties, coalesce(p.allow_heavy, false), coalesce(pr.suspended, false), p.id is not null
    into v_specs, v_heavy, v_suspended, v_has_plan
    from public.profiles pr left join public.plans p on p.id = pr.plan_id
    where pr.id = v_owner;

  if v_specs is not null then
    if v_suspended or not (v_spec = any (v_specs)) then
      raise exception 'specialty_plan_required' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if v_spec in ('caminhoes', 'maquinas') and (v_suspended or not v_heavy) then
    raise exception 'heavy_plan_required' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Custo da IA para o administrador (somente leitura). Custo calculado com os preços por
--    milhão de tokens configurados em billing_settings.
-- ---------------------------------------------------------------------
create or replace function public.admin_ai_costs(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_in numeric; v_out numeric; v_est numeric;
  v_since timestamptz := now() - make_interval(days => greatest(least(p_days, 365), 1));
  v jsonb;
begin
  perform public.require_admin();
  select ai_input_usd_per_m, ai_output_usd_per_m, ai_estimate_usd_per_diagnosis into v_in, v_out, v_est from public.billing_settings where id = 1;
  with e as (
    select ue.user_id, ue.kind, ue.counts_quota, ue.conversation_id,
           coalesce(ue.input_tokens, 0) as i, coalesce(ue.output_tokens, 0) as o,
           (ue.input_tokens is not null) as measured,
           pr.plan_id
    from public.usage_events ue left join public.profiles pr on pr.id = ue.user_id
    where ue.created_at >= v_since and not ue.pending and ue.kind in ('assistant_reply', 'diagnosis')
  ),
  tot as (
    select count(*) filter (where kind = 'assistant_reply') as replies,
           count(*) filter (where kind = 'assistant_reply' and counts_quota) as counted,
           count(*) filter (where kind = 'assistant_reply' and not counts_quota) as followups,
           count(distinct conversation_id) filter (where kind = 'assistant_reply') as conversations,
           sum(i) as i, sum(o) as o, count(*) filter (where measured) as measured_calls
    from e
  ),
  per_user as (
    select e.user_id, max(e.plan_id) as plan_id,
           count(*) filter (where kind = 'assistant_reply' and counts_quota) as counted,
           count(distinct conversation_id) filter (where kind = 'assistant_reply') as conversations,
           sum(i) as i, sum(o) as o
    from e group by e.user_id
  ),
  per_plan as (
    select coalesce(plan_id, 'free') as plan_id, count(distinct user_id) as users,
           count(distinct conversation_id) filter (where kind = 'assistant_reply') as conversations,
           sum(i) as i, sum(o) as o
    from e group by coalesce(plan_id, 'free')
  )
  select jsonb_build_object(
    'days', greatest(least(p_days, 365), 1),
    'price_in_per_m', v_in, 'price_out_per_m', v_out, 'estimate_per_diagnosis', v_est,
    'replies', t.replies, 'counted', t.counted, 'followups', t.followups, 'conversations', t.conversations,
    'measured_calls', t.measured_calls,
    'input_tokens', coalesce(t.i, 0), 'output_tokens', coalesce(t.o, 0),
    'cost_usd', round((coalesce(t.i, 0) * v_in + coalesce(t.o, 0) * v_out) / 1000000.0, 4),
    'cost_per_conversation', case when t.conversations > 0 then round((coalesce(t.i, 0) * v_in + coalesce(t.o, 0) * v_out) / 1000000.0 / t.conversations, 4) end,
    'by_plan', coalesce((select jsonb_agg(jsonb_build_object('plan_id', pp.plan_id, 'users', pp.users, 'conversations', pp.conversations,
                          'cost_usd', round((pp.i * v_in + pp.o * v_out) / 1000000.0, 4)) order by pp.plan_id) from per_plan pp), '[]'::jsonb),
    'top_users', coalesce((select jsonb_agg(x order by (x ->> 'cost_usd')::numeric desc) from (
                   select jsonb_build_object('user_id', pu.user_id, 'name', p.full_name, 'plan_id', pu.plan_id,
                          'counted', pu.counted, 'conversations', pu.conversations, 'input_tokens', pu.i, 'output_tokens', pu.o,
                          'cost_usd', round((pu.i * v_in + pu.o * v_out) / 1000000.0, 4)) as x
                   from per_user pu left join public.profiles p on p.id = pu.user_id
                   order by (pu.i * v_in + pu.o * v_out) desc limit 20) s), '[]'::jsonb)
  ) into v from tot t;
  return v;
end;
$$;
revoke execute on function public.admin_ai_costs(integer) from public, anon;
grant execute on function public.admin_ai_costs(integer) to authenticated;

commit;
