-- Migração 21: orçamento enviado ao cliente (link de aprovação) e lembrete de próxima revisão.
-- Só acrescenta colunas novas (vazias) em service_orders e funções novas. Não altera dados existentes,
-- assinaturas, cobranças nem planos. Reverter: ver o bloco "REVERTER" no fim do arquivo.
begin;

alter table public.service_orders
  add column if not exists quote_token uuid unique,
  add column if not exists quote_status text check (quote_status is null or quote_status in ('pending', 'approved', 'rejected')),
  add column if not exists quote_shared_at timestamptz,
  add column if not exists quote_responded_at timestamptz,
  add column if not exists quote_response_name text check (quote_response_name is null or char_length(quote_response_name) <= 80),
  add column if not exists quote_response_total numeric(14, 2),
  add column if not exists next_service_date date,
  add column if not exists next_service_km integer check (next_service_km is null or next_service_km between 0 and 3000000),
  add column if not exists next_service_notified_at timestamptz;

create index if not exists service_orders_next_service_idx
  on public.service_orders (workshop_id, next_service_date)
  where next_service_date is not null and next_service_notified_at is null;

-- A resposta do cliente só muda pelas funções abaixo (a equipe não consegue marcar "aprovado" por conta própria).
create or replace function public.protect_quote_columns()
returns trigger
language plpgsql
as $$
begin
  if coalesce(current_setting('torq.quote_rpc', true), '') <> '1' and (
       new.quote_token is distinct from old.quote_token
    or new.quote_status is distinct from old.quote_status
    or new.quote_shared_at is distinct from old.quote_shared_at
    or new.quote_responded_at is distinct from old.quote_responded_at
    or new.quote_response_name is distinct from old.quote_response_name
    or new.quote_response_total is distinct from old.quote_response_total
  ) then
    raise exception 'quote_protected' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists service_orders_quote_protect on public.service_orders;
create trigger service_orders_quote_protect before update on public.service_orders
  for each row execute function public.protect_quote_columns();

-- Equipe: gera (ou reaproveita) o link do orçamento e deixa a resposta como "aguardando".
create or replace function public.share_quote(p_order uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.service_orders%rowtype;
  tok uuid;
begin
  select * into o from public.service_orders where id = p_order;
  if not found or not public.can_write_workshop(o.workshop_id) then
    raise exception 'plan_required' using errcode = 'P0001';
  end if;
  if o.status = 'canceled' then
    raise exception 'order_closed' using errcode = 'P0001';
  end if;
  tok := coalesce(o.quote_token, gen_random_uuid());
  perform set_config('torq.quote_rpc', '1', true);
  update public.service_orders set
    quote_token = tok,
    quote_shared_at = now(),
    -- Já respondido com o mesmo total: mantém a resposta. Total mudou: volta a "aguardando".
    quote_status = case when o.quote_status is not null and o.quote_status <> 'pending' and o.quote_response_total = o.total then o.quote_status else 'pending' end,
    quote_responded_at = case when o.quote_status is not null and o.quote_status <> 'pending' and o.quote_response_total = o.total then o.quote_responded_at else null end,
    quote_response_name = case when o.quote_status is not null and o.quote_status <> 'pending' and o.quote_response_total = o.total then o.quote_response_name else null end,
    quote_response_total = case when o.quote_status is not null and o.quote_status <> 'pending' and o.quote_response_total = o.total then o.quote_response_total else null end
  where id = p_order;
  perform set_config('torq.quote_rpc', '', true);
  return tok;
end;
$$;
revoke all on function public.share_quote(uuid) from public, anon;
grant execute on function public.share_quote(uuid) to authenticated;

-- Público (sem login): dados do orçamento pelo link. Não mostra observações internas nem dados de contato do cliente.
create or replace function public.public_quote(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'number', o.number,
    'order_status', o.status,
    'status', o.quote_status,
    'responded_at', o.quote_responded_at,
    'response_name', o.quote_response_name,
    'response_total', o.quote_response_total,
    'total', o.total,
    'complaint', o.complaint,
    'diagnosis', o.diagnosis,
    'opened_at', o.opened_at,
    'client', split_part(c.name, ' ', 1),
    'vehicle', jsonb_build_object('make', v.make, 'model', v.model, 'year', v.year, 'plate', v.plate),
    'workshop', jsonb_build_object('name', w.name, 'phone', w.phone, 'city', w.city, 'country', w.country, 'currency', w.currency,
                                   'logo', (select l.data from public.workshop_logos l where l.workshop_id = w.id)),
    'items', coalesce((select jsonb_agg(jsonb_build_object('kind', i.kind, 'description', i.description, 'quantity', i.quantity, 'unit_price', i.unit_price) order by i.created_at)
                       from public.service_order_items i where i.order_id = o.id), '[]'::jsonb)
  )
  from public.service_orders o
  join public.clients c on c.id = o.client_id
  join public.shop_vehicles v on v.id = o.vehicle_id
  join public.workshops w on w.id = o.workshop_id
  where o.quote_token = p_token and o.quote_status is not null;
$$;
revoke all on function public.public_quote(uuid) from public;
grant execute on function public.public_quote(uuid) to anon, authenticated;

-- Público (sem login): o cliente aprova ou recusa. Só uma vez por envio; fica registrado nome, data e total.
create or replace function public.respond_quote(p_token uuid, p_decision text, p_name text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.service_orders%rowtype;
  nm text := left(btrim(coalesce(p_name, '')), 80);
begin
  if p_decision not in ('approved', 'rejected') or char_length(nm) < 2 then
    return 'invalid';
  end if;
  select * into o from public.service_orders where quote_token = p_token for update;
  if not found or o.quote_status is null then return 'not_found'; end if;
  if o.status in ('delivered', 'canceled') then return 'closed'; end if;
  if o.quote_status <> 'pending' then return 'already'; end if;
  perform set_config('torq.quote_rpc', '1', true);
  update public.service_orders set
    quote_status = p_decision,
    quote_responded_at = now(),
    quote_response_name = nm,
    quote_response_total = o.total
  where id = o.id;
  perform set_config('torq.quote_rpc', '', true);
  return 'ok';
end;
$$;
revoke all on function public.respond_quote(uuid, text, text) from public;
grant execute on function public.respond_quote(uuid, text, text) to anon, authenticated;

commit;

-- REVERTER (só se precisar desfazer; apaga os links e lembretes gravados depois desta migração):
-- begin;
-- drop function if exists public.respond_quote(uuid, text, text);
-- drop function if exists public.public_quote(uuid);
-- drop function if exists public.share_quote(uuid);
-- drop trigger if exists service_orders_quote_protect on public.service_orders;
-- drop function if exists public.protect_quote_columns();
-- drop index if exists public.service_orders_next_service_idx;
-- alter table public.service_orders
--   drop column if exists quote_token, drop column if exists quote_status, drop column if exists quote_shared_at,
--   drop column if exists quote_responded_at, drop column if exists quote_response_name, drop column if exists quote_response_total,
--   drop column if exists next_service_date, drop column if exists next_service_km, drop column if exists next_service_notified_at;
-- commit;
