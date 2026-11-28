-- TORQ AI · 0008 · Somente dois tipos de conta: Mecânico e Oficina.
-- Rode depois do 0007. Preserva todas as contas existentes:
--   · quem ainda estiver como 'driver' passa a Mecânico;
--   · quem já é dono de uma oficina cadastrada passa a Oficina (mantém o acesso à área da oficina);
--   · os demais continuam Mecânico.

-- 1) Contas existentes
update public.profiles set account_type = 'mechanic' where account_type::text = 'driver';
update public.profiles set account_type = 'workshop'
  where account_type::text = 'mechanic' and id in (select owner_id from public.workshops);

alter table public.profiles drop constraint if exists profiles_account_type_valid;
alter table public.profiles add constraint profiles_account_type_valid
  check (account_type::text in ('mechanic', 'workshop'));

-- 2) Cadastro: o tipo escolhido no formulário (padrão: Mecânico)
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
begin
  if meta ->> 'locale' = 'es' then v_locale := 'es'; end if;
  if meta ->> 'account_type' = 'workshop' then v_type := 'workshop'; end if;

  insert into public.profiles (id, full_name, account_type, locale)
  values (new.id, left(coalesce(meta ->> 'full_name', meta ->> 'name', ''), 120), v_type, v_locale);
  return new;
end;
$$;

-- 3) O próprio usuário não troca o tipo de conta (muda planos e permissões); só o administrador.
revoke update (account_type) on public.profiles from authenticated, anon;

-- 4) Planos por tipo de conta (editável em Admin → Planos)
alter table public.plans add column if not exists account_types text[] not null default array['mechanic', 'workshop'];
alter table public.plans drop constraint if exists plans_account_types_valid;
alter table public.plans add constraint plans_account_types_valid
  check (account_types <@ array['mechanic', 'workshop']);
update public.plans set account_types = array['mechanic'] where id = 'plus';
update public.plans set account_types = array['mechanic', 'workshop'] where id = 'pro';
update public.plans set account_types = array['workshop'] where id = 'business';

-- 5) Pedido de assinatura: só planos do tipo da conta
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

-- 6) Criar uma oficina: somente contas do tipo Oficina, com plano que inclua a área da oficina.
--    Mecânicos continuam podendo ser convidados para a equipe de uma oficina.
create or replace function public.workshop_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles pr where pr.id = new.owner_id and pr.account_type::text = 'workshop') then
    raise exception 'workshop_account_required' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.profiles pr join public.plans p on p.id = pr.plan_id
    where pr.id = new.owner_id and p.allow_workshop and not pr.suspended
  ) then
    raise exception 'plan_required' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- 7) Administrador muda o tipo de uma conta
create or replace function public.admin_set_account_type(p_user uuid, p_type text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  if p_type not in ('mechanic', 'workshop') then raise exception 'invalid_type' using errcode = 'P0001'; end if;
  update public.profiles set account_type = p_type::public.account_type where id = p_user;
end;
$$;
revoke execute on function public.admin_set_account_type(uuid, text) from public, anon;
grant execute on function public.admin_set_account_type(uuid, text) to authenticated;

-- 8) Indicadores do admin: Mecânicos e Oficinas (sem Motoristas)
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
    'mechanics', (select count(*) from public.profiles where account_type::text = 'mechanic'),
    'workshop_accounts', (select count(*) from public.profiles where account_type::text = 'workshop'),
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
