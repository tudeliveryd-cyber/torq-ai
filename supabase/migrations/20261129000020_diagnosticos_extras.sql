-- Migração 20: pacotes de diagnósticos extras (compra avulsa, sem cobrança automática).
-- Valem até o fim do ciclo atual da cota e não acumulam. Só para planos que contam por diagnóstico.
-- Não altera assinaturas, renovações, preços dos planos nem o histórico.
begin;

create table if not exists public.quota_packs (
  id text primary key check (id ~ '^[a-z0-9_]{2,40}$'),
  name text not null check (char_length(name) between 2 and 60),
  diagnoses integer not null check (diagnoses between 1 and 10000),
  price_usd numeric(10, 2) not null check (price_usd > 0),
  active boolean not null default true,
  sort_order integer not null default 0
);
alter table public.quota_packs enable row level security;
drop policy if exists "quota_packs_read" on public.quota_packs;
create policy "quota_packs_read" on public.quota_packs for select using (true);
drop policy if exists "quota_packs_admin" on public.quota_packs;
create policy "quota_packs_admin" on public.quota_packs for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.quota_packs to anon, authenticated;
grant insert, update, delete on public.quota_packs to authenticated;

insert into public.quota_packs (id, name, diagnoses, price_usd, sort_order) values
  ('extra50', '+50 diagnósticos', 50, 25, 1),
  ('extra100', '+100 diagnósticos', 100, 45, 2)
on conflict (id) do nothing;

-- Cobrança de pacote extra (sem vínculo com a assinatura, para não travar a renovação)
alter table public.payments drop constraint if exists payments_kind_check;
alter table public.payments add constraint payments_kind_check check (kind in ('subscription', 'renewal', 'courtesy', 'extra'));
alter table public.payments
  add column if not exists pack_id text references public.quota_packs (id) on delete set null,
  add column if not exists extra_diagnoses integer check (extra_diagnoses is null or extra_diagnoses > 0);

-- Diagnósticos extras pagos dentro do ciclo atual de quem paga a IA
create or replace function public.extra_diagnoses_for(p_sponsor uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(p.extra_diagnoses), 0)::integer
  from public.payments p, public.usage_period_for(p_sponsor) up
  where p.user_id = p_sponsor and p.kind = 'extra' and p.status = 'paid'
    and p.paid_at >= up.period_start and p.paid_at < up.period_end;
$$;
revoke execute on function public.extra_diagnoses_for(uuid) from public, anon, authenticated;

-- Pedido de pacote extra (pelo dono do plano; funcionário pede ao responsável)
create or replace function public.extra_request(p_pack text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_pack public.quota_packs%rowtype;
  v_unit text;
  v_grace integer;
  v_id uuid;
begin
  if v_user is null then raise exception 'unauthorized' using errcode = 'P0001'; end if;
  select * into v_pack from public.quota_packs where id = p_pack and active;
  if not found then raise exception 'invalid_pack' using errcode = 'P0001'; end if;
  select pl.quota_unit into v_unit from public.profiles pr join public.plans pl on pl.id = pr.plan_id
    where pr.id = v_user and pr.plan_id <> 'free' and not pr.suspended;
  if v_unit is distinct from 'diagnosis' then raise exception 'plan_required' using errcode = 'P0001'; end if;
  select grace_days into v_grace from public.billing_settings where id = 1;
  -- Um pedido de extra por vez: o anterior ainda não pago é substituído
  update public.payments set status = 'canceled' where user_id = v_user and kind = 'extra' and status = 'pending';
  insert into public.payments (user_id, amount, currency, kind, pack_id, extra_diagnoses, due_at)
    values (v_user, v_pack.price_usd, 'USD', 'extra', v_pack.id, v_pack.diagnoses, now() + make_interval(days => greatest(coalesce(v_grace, 7), 3)))
    returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.extra_request(text) from public, anon;
grant execute on function public.extra_request(text) to authenticated;

-- Confirmação de pagamento: pacote extra só marca como pago (não mexe na assinatura)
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

  if v_pay.kind = 'extra' then
    update public.payments
      set status = 'paid', method = p_method, reference = p_reference, paid_at = p_paid_at,
          amount = coalesce(p_amount, amount), currency = coalesce(p_currency, currency), recorded_by = auth.uid(),
          period_start = (select up.period_start from public.usage_period_for(v_pay.user_id) up),
          period_end = (select up.period_end from public.usage_period_for(v_pay.user_id) up)
      where id = p_payment;
    return;
  end if;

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

-- Cota do mês = limite do plano + extras pagos no ciclo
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
    'extra', public.extra_diagnoses_for(v_sponsor),
    'sponsor_name', case when v_sponsor <> v_user then (select w.name from public.workshops w where w.owner_id = v_sponsor limit 1) end
  );
end;
$$;

-- Reserva de consulta: a cota inclui os extras pagos no ciclo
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
      if v_used >= coalesce(v_cap, 3000) + (case when v_unit = 'diagnosis' then public.extra_diagnoses_for(v_sponsor) else 0 end) then return jsonb_build_object('ok', false, 'error', 'limit_reached'); end if;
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

-- Cobrança de extra não herda a modalidade da assinatura
create or replace function public.payments_snapshot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.billing_interval is null and new.kind <> 'extra' then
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

commit;
