-- =====================================================================
-- TORQ AI — correções da auditoria técnica (28/11/2026)
--
-- O que este arquivo faz (nada aqui apaga dados):
--   1. Assinatura vencida deixa de valer no momento do uso, sem depender
--      da rotina diária (C3).
--   2. A consulta ao assistente passa a ser reservada no banco, de forma
--      que pedidos simultâneos não ultrapassem a cota do plano (M2).
--   3. Fotos e gravações: exige plano com esse recurso e limita os
--      anexos pendentes também no banco (A3).
--   4. Ordem de serviço entregue ou cancelada não aceita mais alteração
--      de itens; é preciso reabrir a ordem (M3).
--   5. Busca de clientes sem diferenciar acentos (M4).
--   6. Índices que faltavam (B9).
--
-- Pode ser executado mais de uma vez sem efeito colateral.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Situação da assinatura conferida na hora (por usuário)
-- ---------------------------------------------------------------------
-- Mesmas regras da rotina diária (billing_run_daily), aplicadas a uma conta.
create or replace function public.billing_refresh_user(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_grace integer;
  v_notice integer;
begin
  if p_user is null then return; end if;
  select grace_days, renewal_notice_days into v_grace, v_notice from public.billing_settings where id = 1;
  v_grace := coalesce(v_grace, 7);
  v_notice := coalesce(v_notice, 5);

  -- Cancelada pelo cliente: encerra no fim do período pago
  update public.subscriptions set status = 'canceled'
    where user_id = p_user and status in ('active', 'past_due') and cancel_at_period_end and current_period_end <= now();

  -- Período vencido sem pagamento: em atraso (o plano continua durante a carência)
  update public.subscriptions set status = 'past_due'
    where user_id = p_user and status = 'active' and not cancel_at_period_end and current_period_end <= now();

  -- Carência esgotada: o plano é retirado
  update public.subscriptions set status = 'expired'
    where user_id = p_user and status = 'past_due' and current_period_end + make_interval(days => v_grace) <= now();

  -- Cobrança de renovação, se ainda não existir
  insert into public.payments (subscription_id, user_id, amount, currency, kind, period_start, due_at)
  select s.id, s.user_id, public.plan_price(s.plan_id, s.billing_interval), 'USD', 'renewal', s.current_period_end, s.current_period_end
  from public.subscriptions s
  where s.user_id = p_user and s.status in ('active', 'past_due') and not s.cancel_at_period_end and s.provider = 'manual'
    and s.current_period_end <= now() + make_interval(days => v_notice)
    and coalesce(public.plan_price(s.plan_id, s.billing_interval), 0) > 0
    and not exists (select 1 from public.payments p where p.subscription_id = s.id and p.status = 'pending');
end;
$$;
revoke execute on function public.billing_refresh_user(uuid) from public, anon, authenticated;

-- Chamada pelo próprio sistema quando o usuário abre uma tela ou usa o assistente.
create or replace function public.billing_refresh_me()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.billing_refresh_user((select auth.uid()));
end;
$$;
revoke execute on function public.billing_refresh_me() from public, anon;
grant execute on function public.billing_refresh_me() to authenticated;

-- ---------------------------------------------------------------------
-- 2. Reserva da consulta (cota do plano e limite por minuto sem brecha)
-- ---------------------------------------------------------------------
alter table public.usage_events add column if not exists pending boolean not null default false;

-- Reserva uma chamada paga à IA. Devolve {ok:true,id} ou {ok:false,error}.
--   p_kind = 'assistant_reply': uma consulta ao assistente (cota mensal e limite por minuto)
--   p_kind = 'diagnosis': uma ficha de diagnóstico (plano ativo, limite por minuto e no máximo
--            uma ficha por resposta do assistente naquela conversa)
-- Uma trava por usuário garante que dois pedidos simultâneos não passem do limite.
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

-- Conclui a reserva: confirma a chamada (com os dados de consumo) ou a devolve se a IA falhou.
create or replace function public.usage_finish(
  p_id bigint,
  p_success boolean,
  p_kind text default 'assistant_reply',
  p_conversation uuid default null,
  p_model text default null,
  p_input_tokens integer default null,
  p_output_tokens integer default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then return; end if;
  if p_success then
    -- created_at passa a ser o horário de conclusão: a regra da ficha compara "resposta concluída"
    -- com "última ficha", e a reserva pode ter começado antes de uma ficha gerada em paralelo
    update public.usage_events
      set pending = false, created_at = now(), conversation_id = coalesce(p_conversation, conversation_id), model = left(p_model, 80),
          input_tokens = greatest(p_input_tokens, 0), output_tokens = greatest(p_output_tokens, 0)
      where id = p_id and user_id = v_user and pending;
    if not found and p_kind in ('assistant_reply', 'diagnosis') then
      -- A reserva não existe mais: registra a chamada mesmo assim, para que nunca fique sem registro
      insert into public.usage_events (user_id, kind, conversation_id, model, input_tokens, output_tokens)
        values (v_user, p_kind, p_conversation, left(p_model, 80), greatest(p_input_tokens, 0), greatest(p_output_tokens, 0));
    end if;
  else
    delete from public.usage_events where id = p_id and user_id = v_user and pending;
  end if;
end;
$$;
revoke execute on function public.usage_finish(bigint, boolean, text, uuid, text, integer, integer) from public, anon;
grant execute on function public.usage_finish(bigint, boolean, text, uuid, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Fotos e gravações: plano e limite de anexos pendentes no banco
-- ---------------------------------------------------------------------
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
  select pl.allow_media into v_allowed
    from public.profiles pr join public.plans pl on pl.id = pr.plan_id
    where pr.id = new.user_id;
  if not coalesce(v_allowed, false) then
    raise exception 'plan_required' using errcode = 'P0001';
  end if;
  -- Anexos registrados e ainda não enviados numa mensagem (a tela limita a 12)
  select count(*) into v_pending from public.attachments where user_id = new.user_id and message_id is null;
  if v_pending >= 30 then
    raise exception 'attachments_limit' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists attachments_plan_limit on public.attachments;
create trigger attachments_plan_limit before insert on public.attachments
  for each row execute function public.attachments_before_insert();

-- ---------------------------------------------------------------------
-- 4. OS entregue ou cancelada: itens travados (reabrir para alterar)
-- ---------------------------------------------------------------------
create or replace function public.service_order_items_closed_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.order_status;
begin
  -- Exclusões em cascata (oficina ou conta excluída) não passam por esta trava
  if pg_trigger_depth() > 1 then return coalesce(new, old); end if;
  if tg_op in ('UPDATE', 'DELETE') then
    select status into v_status from public.service_orders where id = old.order_id;
    if v_status in ('delivered', 'canceled') then raise exception 'order_closed' using errcode = 'P0001'; end if;
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    select status into v_status from public.service_orders where id = new.order_id;
    if v_status in ('delivered', 'canceled') then raise exception 'order_closed' using errcode = 'P0001'; end if;
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists service_order_items_closed on public.service_order_items;
create trigger service_order_items_closed before insert or update or delete on public.service_order_items
  for each row execute function public.service_order_items_closed_guard();

-- ---------------------------------------------------------------------
-- 5. Busca de clientes sem diferenciar maiúsculas e acentos
-- ---------------------------------------------------------------------
create or replace function public.search_norm(t text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select translate(
    lower(coalesce(t, '')),
    'áàâãäåéèêëíìîïóòôõöúùûüçñýÿÁÀÂÃÄÅÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑÝ',
    'aaaaaaeeeeiiiiooooouuuucnyyaaaaaaeeeeiiiiooooouuuucny'
  );
$$;
grant execute on function public.search_norm(text) to anon, authenticated, service_role;

alter table public.clients
  add column if not exists search_text text
  generated always as (public.search_norm(name) || ' ' || public.search_norm(phone) || ' ' || public.search_norm(document)) stored;

-- ---------------------------------------------------------------------
-- 6. Índices que faltavam nas ligações entre tabelas
-- ---------------------------------------------------------------------
create index if not exists service_orders_client_idx on public.service_orders (client_id);
create index if not exists service_orders_conversation_idx on public.service_orders (conversation_id) where conversation_id is not null;
create index if not exists service_orders_created_by_idx on public.service_orders (created_by);
create index if not exists service_order_items_workshop_idx on public.service_order_items (workshop_id);
create index if not exists appointments_client_idx on public.appointments (client_id) where client_id is not null;
create index if not exists appointments_vehicle_idx on public.appointments (vehicle_id) where vehicle_id is not null;
create index if not exists payments_subscription_idx on public.payments (subscription_id);
create index if not exists payments_recorded_by_idx on public.payments (recorded_by) where recorded_by is not null;
create index if not exists subscriptions_plan_idx on public.subscriptions (plan_id);
create index if not exists profiles_plan_idx on public.profiles (plan_id);
create index if not exists messages_user_idx on public.messages (user_id);
create index if not exists reports_conversation_idx on public.reports (conversation_id);
create index if not exists usage_events_conversation_idx on public.usage_events (conversation_id) where conversation_id is not null;
create index if not exists app_events_user_idx on public.app_events (user_id) where user_id is not null;
create index if not exists support_tickets_user_idx on public.support_tickets (user_id) where user_id is not null;
