-- Migração 29: Comercial — agenda de visitas mais segura.
-- 1) Excluir visita sem apagar de verdade: ela vai para "Excluídas" e pode ser restaurada.
--    Uma visita já realizada continua no histórico e no relatório mesmo se for excluída da agenda.
-- 2) Histórico de alterações de cada visita (cópia de antes de cada mudança) e "Desfazer".
-- 3) Visita extra: atendimento feito sem agendamento (marcada como extra) e valor, quando houve venda.
-- Só acrescenta colunas vazias, uma tabela e duas funções. Não apaga nem muda nenhum dado existente
-- e não mexe em nenhuma outra parte do TORQ AI.
-- Reverter: bloco "REVERTER" no fim do arquivo.

begin;

-- 1. Novas colunas da visita (todas vazias / falso para as visitas que já existem)
alter table public.sales_visits add column if not exists deleted_at timestamptz;
alter table public.sales_visits add column if not exists deleted_by text check (deleted_by is null or char_length(deleted_by) <= 120);
alter table public.sales_visits add column if not exists delete_reason text check (delete_reason is null or char_length(delete_reason) <= 300);
alter table public.sales_visits add column if not exists unscheduled boolean not null default false;
alter table public.sales_visits add column if not exists amount numeric(14, 0) check (amount is null or amount >= 0);
create index if not exists sales_visits_deleted_idx on public.sales_visits (deleted_at) where deleted_at is not null;

-- 2. Novas ações no histórico da visita: excluída, restaurada, desfeita, visita extra
alter table public.sales_visit_log drop constraint if exists sales_visit_log_action_check;
alter table public.sales_visit_log
  add constraint sales_visit_log_action_check
  check (action in ('created', 'rescheduled', 'reported', 'edited', 'canceled', 'follow_up', 'closed', 'deleted', 'restored', 'undone', 'extra'));

-- 3. Versões: antes de cada mudança, o banco guarda como a visita estava
create table if not exists public.sales_visit_versions (
  id bigint generated always as identity primary key,
  visit_id uuid not null references public.sales_visits (id) on delete cascade,
  snapshot jsonb not null,
  changed text[] not null default '{}',
  by_undo boolean not null default false,
  undone_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists sales_visit_versions_visit_idx on public.sales_visit_versions (visit_id, id desc);

alter table public.sales_visit_versions enable row level security;
drop policy if exists "sales_visit_versions_read" on public.sales_visit_versions;
create policy "sales_visit_versions_read" on public.sales_visit_versions for select to authenticated using (public.is_sales_staff());
-- (ninguém grava direto: só o gatilho e a função de desfazer, abaixo)

create or replace function public.sales_visit_track()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  tracked constant text[] := array[
    'rep_id', 'kind', 'business_name', 'contact_name', 'contact_phone', 'address', 'city', 'maps_url',
    'scheduled_at', 'product_ids', 'instructions', 'status', 'interest', 'result_notes', 'reported_at',
    'did_demo', 'sent_proposal', 'amount', 'deleted_at', 'deleted_by', 'delete_reason'
  ];
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  diff text[];
begin
  select coalesce(array_agg(k order by k), '{}') into diff
  from unnest(tracked) as k
  where (n -> k) is distinct from (o -> k);
  if cardinality(diff) = 0 then
    return new;
  end if;
  insert into public.sales_visit_versions (visit_id, snapshot, changed, by_undo)
  values (old.id, o, diff, coalesce(current_setting('app.sales_undo', true), '') = '1');
  return new;
end;
$$;
revoke all on function public.sales_visit_track() from public, anon, authenticated;

drop trigger if exists sales_visits_track on public.sales_visits;
create trigger sales_visits_track
  after update on public.sales_visits
  for each row execute function public.sales_visit_track();

-- 4. Desfazer a última alteração de uma visita (só a equipe comercial / administradores).
--    Volta apenas os campos que mudaram naquela alteração. O próprio desfazer também fica guardado.
create or replace function public.sales_visit_undo(p_visit uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  ver public.sales_visit_versions%rowtype;
  cur public.sales_visits%rowtype;
  r public.sales_visits%rowtype;
  patch jsonb;
begin
  if not public.is_sales_staff() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  select * into cur from public.sales_visits where id = p_visit for update;
  if not found then
    return null;
  end if;
  select * into ver from public.sales_visit_versions
  where visit_id = p_visit and undone_at is null and not by_undo
  order by id desc limit 1
  for update;
  if not found then
    return null;
  end if;
  select coalesce(jsonb_object_agg(k, ver.snapshot -> k), '{}'::jsonb) into patch from unnest(ver.changed) as k;
  r := jsonb_populate_record(cur, patch);
  perform set_config('app.sales_undo', '1', true);
  update public.sales_visits set
    rep_id = r.rep_id, kind = r.kind, business_name = r.business_name, contact_name = r.contact_name,
    contact_phone = r.contact_phone, address = r.address, city = r.city, maps_url = r.maps_url,
    scheduled_at = r.scheduled_at, product_ids = r.product_ids, instructions = r.instructions,
    status = r.status, interest = r.interest, result_notes = r.result_notes, reported_at = r.reported_at,
    did_demo = r.did_demo, sent_proposal = r.sent_proposal, amount = r.amount,
    deleted_at = r.deleted_at, deleted_by = r.deleted_by, delete_reason = r.delete_reason,
    updated_at = now()
  where id = p_visit;
  perform set_config('app.sales_undo', '', true);
  update public.sales_visit_versions set undone_at = now() where id = ver.id;
  return jsonb_build_object('version', ver.id, 'changed', to_jsonb(ver.changed), 'at', ver.created_at);
end;
$$;
revoke all on function public.sales_visit_undo(uuid) from public, anon;
grant execute on function public.sales_visit_undo(uuid) to authenticated;

commit;

-- REVERTER (só se precisar desfazer; as visitas extras continuam como visitas normais realizadas):
-- begin;
-- drop trigger if exists sales_visits_track on public.sales_visits;
-- drop function if exists public.sales_visit_undo(uuid);
-- drop function if exists public.sales_visit_track();
-- drop table if exists public.sales_visit_versions;
-- delete from public.sales_visit_log where action in ('deleted', 'restored', 'undone', 'extra');
-- alter table public.sales_visit_log drop constraint if exists sales_visit_log_action_check;
-- alter table public.sales_visit_log add constraint sales_visit_log_action_check check (action in ('created', 'rescheduled', 'reported', 'edited', 'canceled', 'follow_up', 'closed'));
-- alter table public.sales_visits drop column if exists amount;
-- alter table public.sales_visits drop column if exists unscheduled;
-- alter table public.sales_visits drop column if exists delete_reason;
-- alter table public.sales_visits drop column if exists deleted_by;
-- alter table public.sales_visits drop column if exists deleted_at;
-- commit;
