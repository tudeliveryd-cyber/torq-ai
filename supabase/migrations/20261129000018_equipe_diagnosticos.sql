-- Migração 18: nos planos novos (por diagnóstico), os funcionários da oficina usam a IA pelo plano
-- do dono, dividindo a cota de diagnósticos do mês. Vale só para funcionários dentro do limite de
-- pessoas do plano e sem plano próprio. Planos antigos continuam como antes (IA individual).
-- Não altera assinaturas, pagamentos, preços nem o histórico.
begin;

-- Quem paga a IA de uma pessoa: ela mesma (se tem plano) ou o dono da oficina (plano novo)
create or replace function public.ai_sponsor(p_user uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select pr.id from public.profiles pr where pr.id = p_user and pr.plan_id <> 'free'),
    (select w.owner_id
       from public.workshop_members m
       join public.workshops w on w.id = m.workshop_id
       join public.profiles op on op.id = w.owner_id
       join public.plans p on p.id = op.plan_id
      where m.user_id = p_user and m.role = 'staff'
        and p.quota_unit = 'diagnosis' and p.allow_workshop and not op.suspended
        and (
          select count(*) from public.workshop_members o
          where o.workshop_id = m.workshop_id and o.role = 'staff'
            and (o.created_at, o.user_id) < (m.created_at, m.user_id)
        ) < greatest(coalesce(p.max_team_members, 1) - 1, 0)
      limit 1),
    p_user);
$$;
revoke execute on function public.ai_sponsor(uuid) from public, anon, authenticated;

-- Plano que vale para a pessoa (o próprio ou o da oficina)
create or replace function public.effective_plan_id(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select pr.plan_id from public.profiles pr where pr.id = public.ai_sponsor(p_user);
$$;
revoke execute on function public.effective_plan_id(uuid) from public, anon, authenticated;

create or replace function public.has_active_plan(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles pr
    where pr.id = p_user and not pr.suspended
      and coalesce(public.effective_plan_id(p_user), 'free') <> 'free'
  );
$$;

-- Fotos e ditado: pelo plano que vale para a pessoa
create or replace function public.attachments_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_allowed boolean;
  v_pending integer;
begin
  select pl.allow_media into v_allowed from public.plans pl where pl.id = public.effective_plan_id(new.user_id);
  if not coalesce(v_allowed, false) then
    raise exception 'plan_required' using errcode = 'P0001';
  end if;
  select count(*) into v_pending from public.attachments where user_id = new.user_id and message_id is null;
  if v_pending >= 30 then
    raise exception 'attachments_limit' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- Veículos da garagem do funcionário: também pelo plano que vale para ele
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

  select p.specialties, coalesce(p.allow_heavy, false) into v_specs, v_heavy
    from public.plans p where p.id = public.effective_plan_id(v_owner);
  select coalesce(pr.suspended, false) into v_suspended from public.profiles pr where pr.id = v_owner;

  if v_specs is not null then
    if v_suspended or not (v_spec = any (v_specs)) then
      raise exception 'specialty_plan_required' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if v_spec in ('caminhoes', 'maquinas') and (v_suspended or not coalesce(v_heavy, false)) then
    raise exception 'heavy_plan_required' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- Cada consulta registra quem pagou (o próprio ou o dono da oficina)
alter table public.usage_events add column if not exists billed_to uuid references auth.users (id) on delete set null;
create index if not exists usage_events_billed_idx on public.usage_events (billed_to, created_at desc) where billed_to is not null;

create or replace function public.usage_begin(p_kind text default 'assistant_reply', p_conversation uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_sponsor uuid;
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

  perform public.billing_refresh_user(v_user);
  v_sponsor := public.ai_sponsor(v_user);
  if v_sponsor <> v_user then perform public.billing_refresh_user(v_sponsor); v_sponsor := public.ai_sponsor(v_user); end if;
  -- A trava é por quem paga: pedidos da equipe inteira não ultrapassam a cota da oficina
  perform pg_advisory_xact_lock(hashtextextended('torq-usage:' || v_sponsor::text, 0));
  delete from public.usage_events where user_id = v_user and pending and created_at < now() - interval '15 minutes';

  select suspended into v_suspended from public.profiles where id = v_user;
  if not found then return jsonb_build_object('ok', false, 'error', 'unauthorized'); end if;
  if v_suspended then return jsonb_build_object('ok', false, 'error', 'account_suspended'); end if;
  select pl.id, pl.monthly_queries, pl.quota_unit into v_plan_id, v_cap, v_unit
    from public.profiles pr join public.plans pl on pl.id = pr.plan_id
    where pr.id = v_sponsor;
  if v_plan_id is null or v_plan_id = 'free' then return jsonb_build_object('ok', false, 'error', 'no_plan'); end if;

  if p_kind = 'assistant_reply' then
    if p_conversation is not null and not exists (select 1 from public.conversations where id = p_conversation and user_id = v_user) then
      return jsonb_build_object('ok', false, 'error', 'unauthorized');
    end if;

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
        where coalesce(billed_to, user_id) = v_sponsor and kind = 'assistant_reply' and counts_quota
          and created_at >= (select up.period_start from public.usage_period_for(v_sponsor) up);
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
    v_counts := false;
  end if;

  insert into public.usage_events (user_id, kind, conversation_id, pending, counts_quota, billed_to)
    values (v_user, p_kind, p_conversation, true, v_counts, v_sponsor)
    returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'counts', v_counts, 'shared', v_sponsor <> v_user);
end;
$$;
revoke execute on function public.usage_begin(text, uuid) from public, anon;
grant execute on function public.usage_begin(text, uuid) to authenticated;

-- Resumo para o aplicativo: plano que vale, se é da oficina, uso do mês e período
create or replace function public.my_usage()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_sponsor uuid;
  v_start timestamptz;
  v_end timestamptz;
  v_plan text;
  v_used integer;
begin
  if v_user is null then return null; end if;
  v_sponsor := public.ai_sponsor(v_user);
  select plan_id into v_plan from public.profiles where id = v_sponsor;
  select up.period_start, up.period_end into v_start, v_end from public.usage_period_for(v_sponsor) up;
  select count(*) into v_used from public.usage_events
    where coalesce(billed_to, user_id) = v_sponsor and kind = 'assistant_reply' and counts_quota and created_at >= v_start;
  return jsonb_build_object(
    'plan_id', v_plan, 'shared', v_sponsor <> v_user, 'used', v_used,
    'period_start', v_start, 'period_end', v_end,
    'sponsor_name', case when v_sponsor <> v_user then (select w.name from public.workshops w where w.owner_id = v_sponsor limit 1) end
  );
end;
$$;
revoke execute on function public.my_usage() from public, anon;
grant execute on function public.my_usage() to authenticated;

-- Custo da IA no admin: atribuído ao plano de quem pagou (dono da oficina)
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
    from public.usage_events ue left join public.profiles pr on pr.id = coalesce(ue.billed_to, ue.user_id)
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
