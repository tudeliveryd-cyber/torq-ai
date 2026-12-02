-- Migração 28: Comercial — bloquear e liberar de verdade no sistema do cliente (Etapa 3).
-- Guarda, em cada cliente, se o último bloqueio/liberação chegou ao sistema dele (ok ou erro, com a mensagem)
-- e a referência da ficha quando precisa (ex.: a ficha do negócio na Guía).
-- Não apaga nem altera dados existentes: só cria colunas vazias. Não mexe em nada fora do Comercial.

begin;

alter table public.sales_clients add column if not exists link_ref text;
alter table public.sales_clients drop constraint if exists sales_clients_link_ref_check;
alter table public.sales_clients add constraint sales_clients_link_ref_check check (link_ref is null or char_length(link_ref) <= 160);
alter table public.sales_clients add column if not exists sync_state text;
alter table public.sales_clients drop constraint if exists sales_clients_sync_state_check;
alter table public.sales_clients add constraint sales_clients_sync_state_check check (sync_state is null or sync_state in ('ok', 'error'));
alter table public.sales_clients add column if not exists sync_error text;
alter table public.sales_clients drop constraint if exists sales_clients_sync_error_check;
alter table public.sales_clients add constraint sales_clients_sync_error_check check (sync_error is null or char_length(sync_error) <= 300);
alter table public.sales_clients add column if not exists sync_at timestamptz;

alter table public.sales_client_log drop constraint if exists sales_client_log_action_check;
alter table public.sales_client_log add constraint sales_client_log_action_check
  check (action in ('blocked', 'unblocked', 'paid', 'unpaid', 'system_blocked', 'system_unblocked', 'system_error'));

commit;

-- REVERTER (só se precisar; antes, apague do histórico as linhas 'system_%'):
-- begin;
-- alter table public.sales_client_log drop constraint if exists sales_client_log_action_check;
-- alter table public.sales_client_log add constraint sales_client_log_action_check check (action in ('blocked', 'unblocked', 'paid', 'unpaid'));
-- alter table public.sales_clients drop column if exists sync_at;
-- alter table public.sales_clients drop column if exists sync_error;
-- alter table public.sales_clients drop column if exists sync_state;
-- alter table public.sales_clients drop column if exists link_ref;
-- commit;
