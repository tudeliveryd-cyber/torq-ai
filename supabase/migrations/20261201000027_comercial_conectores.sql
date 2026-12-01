-- Migração 27: Comercial como painel único — clientes de todos os sistemas aparecem sozinhos (Etapa 2).
-- 1) Cada sistema do Comercial pode ser ligado a um conector (TORQ, Vitrix, Guía, Agenda, Caixa, Púlpito, Igrejas).
-- 2) Cada cliente guarda de qual sistema veio, quando foi cadastrado lá, o primeiro vencimento (para dar dias grátis)
--    e se ainda falta confirmar o valor. O mesmo cliente nunca é trazido duas vezes do mesmo sistema
--    (índice único por sistema + id no sistema).
-- 3) Registro da última busca de cada conector.
-- Não apaga nem altera dados existentes. Não mexe em nada fora do Comercial.

begin;

alter table public.sales_products add column if not exists connector text;
alter table public.sales_products drop constraint if exists sales_products_connector_check;
alter table public.sales_products add constraint sales_products_connector_check
  check (connector is null or connector in ('torq', 'vitrix', 'guia', 'agenda', 'caixa', 'pulpito', 'igreja', 'outro'));
create unique index if not exists sales_products_connector_key on public.sales_products (connector) where connector is not null;

alter table public.sales_clients add column if not exists source text;
alter table public.sales_clients drop constraint if exists sales_clients_source_check;
alter table public.sales_clients add constraint sales_clients_source_check
  check (source is null or source in ('torq', 'vitrix', 'guia', 'agenda', 'caixa', 'pulpito', 'igreja', 'outro'));
alter table public.sales_clients add column if not exists registered_at timestamptz;
alter table public.sales_clients add column if not exists first_due date;
alter table public.sales_clients add column if not exists needs_review boolean not null default false;
create unique index if not exists sales_clients_source_external_key on public.sales_clients (source, external_id)
  where source is not null and external_id is not null;
create index if not exists sales_clients_review_idx on public.sales_clients (needs_review) where needs_review;

create table if not exists public.sales_sync (
  connector text primary key check (connector in ('torq', 'vitrix', 'guia', 'agenda', 'caixa', 'pulpito', 'igreja', 'outro', 'central')),
  last_run timestamptz,
  last_ok timestamptz,
  last_error text check (last_error is null or char_length(last_error) <= 500),
  found integer not null default 0,
  added integer not null default 0
);
alter table public.sales_sync enable row level security;
drop policy if exists "sales_sync_team" on public.sales_sync;
create policy "sales_sync_team" on public.sales_sync for all to authenticated using (public.is_sales_staff()) with check (public.is_sales_staff());

commit;

-- REVERTER (só se precisar desfazer):
-- begin;
-- drop table if exists public.sales_sync;
-- drop index if exists public.sales_clients_review_idx;
-- drop index if exists public.sales_clients_source_external_key;
-- alter table public.sales_clients drop column if exists needs_review;
-- alter table public.sales_clients drop column if exists first_due;
-- alter table public.sales_clients drop column if exists registered_at;
-- alter table public.sales_clients drop column if exists source;
-- drop index if exists public.sales_products_connector_key;
-- alter table public.sales_products drop column if exists connector;
-- commit;
