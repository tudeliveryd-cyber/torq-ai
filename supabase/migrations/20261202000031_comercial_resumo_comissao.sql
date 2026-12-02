-- Migração 31: Painel Araújo Tech — comissão dos vendedores e cobranças com link de pagamento.
-- 1) Regra de comissão (geral, no sales_config, e por vendedor, numa tabela própria).
-- 2) Comissões já pagas aos vendedores (uma por vendedor e mês).
-- 3) Cobranças com link de pagamento (Pagopar), que viram "pago" sozinhas quando o Pagopar avisa;
--    e o documento/e-mail de quem paga, que o Pagopar exige.
-- Só o administrador altera regra, marca comissão paga e mexe nas cobranças; a equipe comercial só vê.
-- Não apaga nem altera dados existentes. Não mexe em nada fora do Comercial.

begin;

-- 1. Regra geral de comissão
alter table public.sales_config add column if not exists commission_mode text not null default 'recurring';
alter table public.sales_config drop constraint if exists sales_config_commission_mode_check;
alter table public.sales_config add constraint sales_config_commission_mode_check check (commission_mode in ('recurring', 'first', 'fixed'));
alter table public.sales_config add column if not exists commission_pct numeric(5, 2) not null default 10 check (commission_pct between 0 and 100);
alter table public.sales_config add column if not exists commission_fixed numeric(14, 0) not null default 0 check (commission_fixed >= 0);

-- Regra própria de um vendedor (vazio = usa a geral)
create table if not exists public.sales_commission_rules (
  rep_id uuid primary key references public.sales_reps (id) on delete cascade,
  pct numeric(5, 2) check (pct is null or pct between 0 and 100),
  fixed numeric(14, 0) check (fixed is null or fixed >= 0),
  updated_at timestamptz not null default now(),
  updated_by text check (updated_by is null or char_length(updated_by) <= 120)
);

-- 2. Comissão paga ao vendedor (mês = primeiro dia do mês)
create table if not exists public.sales_commission_payouts (
  id bigint generated always as identity primary key,
  rep_id uuid not null references public.sales_reps (id) on delete cascade,
  period date not null check (extract(day from period) = 1),
  amount numeric(14, 0) not null default 0 check (amount >= 0),
  paid_at timestamptz not null default now(),
  paid_by text check (paid_by is null or char_length(paid_by) <= 120),
  unique (rep_id, period)
);

-- 3. Cobranças com link de pagamento
-- Dados que o Pagopar pede de quem paga (documento e e-mail)
alter table public.sales_clients add column if not exists billing_doc text check (billing_doc is null or char_length(billing_doc) <= 30);
alter table public.sales_clients add column if not exists billing_email text check (billing_email is null or char_length(billing_email) <= 200);
create table if not exists public.sales_charges (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.sales_clients (id) on delete cascade,
  period date not null check (extract(day from period) = 1),
  amount numeric(14, 0) not null check (amount > 0),
  provider text not null check (char_length(provider) <= 40),
  provider_ref text check (provider_ref is null or char_length(provider_ref) <= 200),
  link text check (link is null or (char_length(link) <= 1000 and link ~ '^https://')),
  status text not null default 'pending' check (status in ('pending', 'paid', 'canceled', 'error')),
  error text check (error is null or char_length(error) <= 500),
  created_at timestamptz not null default now(),
  created_by text check (created_by is null or char_length(created_by) <= 120),
  paid_at timestamptz
);
create index if not exists sales_charges_client_idx on public.sales_charges (client_id, period);
create unique index if not exists sales_charges_ref_idx on public.sales_charges (provider, provider_ref) where provider_ref is not null;

alter table public.sales_commission_rules enable row level security;
alter table public.sales_commission_payouts enable row level security;
alter table public.sales_charges enable row level security;
drop policy if exists "sales_commission_rules_read" on public.sales_commission_rules;
create policy "sales_commission_rules_read" on public.sales_commission_rules for select to authenticated using (public.is_sales_staff());
drop policy if exists "sales_commission_rules_admin" on public.sales_commission_rules;
create policy "sales_commission_rules_admin" on public.sales_commission_rules for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "sales_commission_payouts_read" on public.sales_commission_payouts;
create policy "sales_commission_payouts_read" on public.sales_commission_payouts for select to authenticated using (public.is_sales_staff());
drop policy if exists "sales_commission_payouts_admin" on public.sales_commission_payouts;
create policy "sales_commission_payouts_admin" on public.sales_commission_payouts for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "sales_charges_read" on public.sales_charges;
create policy "sales_charges_read" on public.sales_charges for select to authenticated using (public.is_sales_staff());
drop policy if exists "sales_charges_admin" on public.sales_charges;
create policy "sales_charges_admin" on public.sales_charges for all to authenticated using (public.is_admin()) with check (public.is_admin());

commit;

-- REVERTER (só se precisar desfazer):
-- begin;
-- drop table if exists public.sales_charges;
-- drop table if exists public.sales_commission_payouts;
-- drop table if exists public.sales_commission_rules;
-- alter table public.sales_clients drop column if exists billing_doc, drop column if exists billing_email;
-- alter table public.sales_config drop column if exists commission_mode, drop column if exists commission_pct, drop column if exists commission_fixed;
-- commit;
