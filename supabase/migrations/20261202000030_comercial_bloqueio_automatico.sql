-- Migração 30: Painel Araújo Tech — bloqueio automático diário (Etapa 4).
-- Uma configuração única do painel: bloqueio automático ligado ou desligado (começa DESLIGADO)
-- e o resultado da última rotina diária. Só o administrador liga/desliga; a equipe comercial só vê.
-- Não apaga nem altera dados existentes. Não mexe em nada fora do Comercial.

begin;

create table if not exists public.sales_config (
  id smallint primary key default 1 check (id = 1),
  auto_block boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by text check (updated_by is null or char_length(updated_by) <= 120),
  auto_last_run timestamptz,
  auto_last_count integer not null default 0,
  auto_last_error text check (auto_last_error is null or char_length(auto_last_error) <= 500)
);
insert into public.sales_config (id) values (1) on conflict (id) do nothing;

alter table public.sales_config enable row level security;
drop policy if exists "sales_config_read" on public.sales_config;
create policy "sales_config_read" on public.sales_config for select to authenticated using (public.is_sales_staff());
drop policy if exists "sales_config_admin" on public.sales_config;
create policy "sales_config_admin" on public.sales_config for update to authenticated using (public.is_admin()) with check (public.is_admin());

commit;

-- REVERTER (só se precisar desfazer):
-- begin;
-- drop table if exists public.sales_config;
-- commit;
