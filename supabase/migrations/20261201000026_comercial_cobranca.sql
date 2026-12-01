-- Migração 26: Comercial — cobrança dos clientes fechados de todos os sistemas (Etapa 1).
-- 1) Cada cliente ganha: dias de tolerância depois do vencimento (padrão 5), o id dele no sistema
--    (ex.: id na Central Araújo Tech ou e-mail no TORQ) e a marcação de bloqueado (quando, quem e por quê).
-- 2) Histórico de cobrança do cliente: bloqueado, desbloqueado, pago, pagamento desfeito.
-- Não apaga nem altera nenhum dado existente: só cria colunas (com valor padrão) e 1 tabela nova,
-- visível apenas para administradores e equipe comercial. Não mexe em nada fora do Comercial.

begin;

alter table public.sales_clients add column if not exists grace_days smallint not null default 5;
alter table public.sales_clients drop constraint if exists sales_clients_grace_days_check;
alter table public.sales_clients add constraint sales_clients_grace_days_check check (grace_days between 0 and 30);
alter table public.sales_clients add column if not exists external_id text;
alter table public.sales_clients drop constraint if exists sales_clients_external_id_check;
alter table public.sales_clients add constraint sales_clients_external_id_check check (external_id is null or char_length(external_id) <= 160);
alter table public.sales_clients add column if not exists blocked_at timestamptz;
alter table public.sales_clients add column if not exists blocked_by text;
alter table public.sales_clients drop constraint if exists sales_clients_blocked_by_check;
alter table public.sales_clients add constraint sales_clients_blocked_by_check check (blocked_by is null or char_length(blocked_by) <= 120);
alter table public.sales_clients add column if not exists block_reason text;
alter table public.sales_clients drop constraint if exists sales_clients_block_reason_check;
alter table public.sales_clients add constraint sales_clients_block_reason_check check (block_reason is null or char_length(block_reason) <= 300);

create table if not exists public.sales_client_log (
  id bigint generated always as identity primary key,
  client_id uuid not null references public.sales_clients (id) on delete cascade,
  actor_name text check (actor_name is null or char_length(actor_name) <= 120),
  action text not null check (action in ('blocked', 'unblocked', 'paid', 'unpaid')),
  detail text check (detail is null or char_length(detail) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists sales_client_log_client_idx on public.sales_client_log (client_id, created_at desc);

alter table public.sales_client_log enable row level security;
drop policy if exists "sales_client_log_team" on public.sales_client_log;
create policy "sales_client_log_team" on public.sales_client_log for all to authenticated using (public.is_sales_staff()) with check (public.is_sales_staff());

commit;

-- REVERTER (só se precisar desfazer):
-- begin;
-- drop table if exists public.sales_client_log;
-- alter table public.sales_clients drop column if exists block_reason;
-- alter table public.sales_clients drop column if exists blocked_by;
-- alter table public.sales_clients drop column if exists blocked_at;
-- alter table public.sales_clients drop column if exists external_id;
-- alter table public.sales_clients drop column if exists grace_days;
-- commit;
