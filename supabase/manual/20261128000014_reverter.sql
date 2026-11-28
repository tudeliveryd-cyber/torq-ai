-- TORQ AI — DESFAZER a migração 14 (use só se algo der errado)
-- Volta a contagem da cota pelo mês do calendário e a regra de exclusão de OS da migração 13.
-- Não apaga nenhum dado. As funções novas de período ficam no banco, sem uso.
begin;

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
        and created_at >= (date_trunc('month', now() at time zone 'UTC') at time zone 'UTC');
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

drop policy if exists "service_orders_delete" on public.service_orders;
create policy "service_orders_delete" on public.service_orders for delete to authenticated
  using (public.can_write_workshop(workshop_id) and public.is_workshop_owner(workshop_id));

commit;
