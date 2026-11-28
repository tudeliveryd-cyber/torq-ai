-- =====================================================================
-- TORQ AI — correções do bloco 2, 28/11/2026
--
-- O que este arquivo faz (nada aqui apaga dados):
--   1. B15: a cota mensal de consultas passa a contar a partir do dia em que a
--      assinatura começou (ex.: assinou dia 18 → cota renova todo dia 18), e não
--      mais pelo mês do calendário. Sem assinatura registrada, vale o mês do calendário.
--   2. M10: o responsável pode excluir uma OS lançada por engano, exceto OS entregue
--      (que faz parte do faturamento). A regra fica no banco.
--
-- Pode ser executado mais de uma vez sem efeito colateral.
-- Tudo roda numa transação só: se qualquer comando falhar, nada é alterado.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. B15: período da cota pela data da assinatura
-- ---------------------------------------------------------------------
-- Uso interno (sem acesso pela API): período mensal atual de qualquer usuário.
create or replace function public.usage_period_for(p_user uuid)
returns table (period_start timestamptz, period_end timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_anchor timestamptz;
  v_now timestamptz := now();
  v_k integer;
begin
  select s.current_period_start into v_anchor
    from public.subscriptions s
    where s.user_id = p_user and s.status in ('active', 'past_due') and s.current_period_start is not null
    order by s.current_period_end desc nulls last
    limit 1;
  if v_anchor is null then
    period_start := date_trunc('month', v_now at time zone 'UTC') at time zone 'UTC';
    period_end := (date_trunc('month', v_now at time zone 'UTC') + interval '1 month') at time zone 'UTC';
    return next;
    return;
  end if;
  -- Quantos meses inteiros desde o início (pode ser negativo numa renovação paga antes do vencimento)
  v_k := (extract(year from v_now at time zone 'UTC')::integer - extract(year from v_anchor at time zone 'UTC')::integer) * 12
       + (extract(month from v_now at time zone 'UTC')::integer - extract(month from v_anchor at time zone 'UTC')::integer);
  if v_anchor + make_interval(months => v_k) > v_now then v_k := v_k - 1; end if;
  if v_anchor + make_interval(months => v_k + 1) <= v_now then v_k := v_k + 1; end if;
  period_start := v_anchor + make_interval(months => v_k);
  period_end := v_anchor + make_interval(months => v_k + 1);
  return next;
end;
$$;
revoke execute on function public.usage_period_for(uuid) from public, anon, authenticated;

-- Para o aplicativo: período da cota de quem está logado.
create or replace function public.usage_period()
returns table (period_start timestamptz, period_end timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.usage_period_for((select auth.uid()));
$$;
revoke execute on function public.usage_period() from public, anon;
grant execute on function public.usage_period() to authenticated;

-- usage_begin: igual à versão da migração 12, contando a cota pelo período acima.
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
  v_suspended boolean;
  v_used integer;
  v_minute integer;
  v_last_reply timestamptz;
  v_last_run timestamptz;
  v_id bigint;
begin
  if v_user is null then return jsonb_build_object('ok', false, 'error', 'unauthorized'); end if;
  if p_kind not in ('assistant_reply', 'diagnosis') then return jsonb_build_object('ok', false, 'error', 'unauthorized'); end if;
  perform pg_advisory_xact_lock(hashtextextended('torq-usage:' || v_user::text, 0));

  perform public.billing_refresh_user(v_user);
  -- Reservas que ficaram abertas (requisição interrompida) deixam de contar depois de 15 minutos
  delete from public.usage_events where user_id = v_user and pending and created_at < now() - interval '15 minutes';

  select pl.id, pl.monthly_queries, pr.suspended into v_plan_id, v_cap, v_suspended
    from public.profiles pr join public.plans pl on pl.id = pr.plan_id
    where pr.id = v_user;
  if not found then return jsonb_build_object('ok', false, 'error', 'unauthorized'); end if;
  if v_suspended then return jsonb_build_object('ok', false, 'error', 'account_suspended'); end if;
  if v_plan_id = 'free' then return jsonb_build_object('ok', false, 'error', 'no_plan'); end if;

  if p_kind = 'assistant_reply' then
    select count(*) into v_used from public.usage_events
      where user_id = v_user and kind = 'assistant_reply'
        and created_at >= (select up.period_start from public.usage_period_for(v_user) up);
    if v_used >= coalesce(v_cap, 3000) then return jsonb_build_object('ok', false, 'error', 'limit_reached'); end if;

    select count(*) into v_minute from public.usage_events
      where user_id = v_user and kind = 'assistant_reply' and created_at >= now() - interval '1 minute';
    if v_minute >= 8 then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  else
    if p_conversation is null or not exists (select 1 from public.conversations where id = p_conversation and user_id = v_user) then
      return jsonb_build_object('ok', false, 'error', 'unauthorized');
    end if;
    -- Outra requisição já está gerando a ficha desta conversa
    if exists (select 1 from public.usage_events where user_id = v_user and kind = 'diagnosis' and conversation_id = p_conversation and pending) then
      return jsonb_build_object('ok', false, 'error', 'busy');
    end if;
    select count(*) into v_minute from public.usage_events
      where user_id = v_user and kind = 'diagnosis' and created_at >= now() - interval '1 minute';
    if v_minute >= 6 then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
    -- Gera de novo só quando há resposta do assistente concluída DEPOIS da última ficha. A comparação
    -- é por horário, e não por quantidade: conversas antigas podem ter mais fichas registradas do
    -- que respostas, e mesmo assim cada resposta nova precisa atualizar a ficha.
    select max(created_at) filter (where kind = 'assistant_reply' and not pending), max(created_at) filter (where kind = 'diagnosis')
      into v_last_reply, v_last_run
      from public.usage_events where user_id = v_user and conversation_id = p_conversation;
    if v_last_reply is null or (v_last_run is not null and v_last_run >= v_last_reply) then
      return jsonb_build_object('ok', false, 'error', 'no_new_reply');
    end if;
  end if;

  insert into public.usage_events (user_id, kind, conversation_id, pending)
    values (v_user, p_kind, p_conversation, true)
    returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;
revoke execute on function public.usage_begin(text, uuid) from public, anon;
grant execute on function public.usage_begin(text, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 2. M10: OS entregue não pode ser excluída (só o responsável exclui as demais)
-- ---------------------------------------------------------------------
drop policy if exists "service_orders_delete" on public.service_orders;
create policy "service_orders_delete" on public.service_orders for delete to authenticated
  using (public.can_write_workshop(workshop_id) and public.is_workshop_owner(workshop_id) and status <> 'delivered');

commit;
