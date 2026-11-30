-- Migração 24: Gestão comercial da Araújo Tech: vendedores, sistemas a apresentar, negócios (funil de vendas
-- por empresa, com histórico de etapas), visitas e retornos, clientes fechados com vencimentos e equipe comercial.
-- Só cria 9 tabelas novas e 1 função, visíveis apenas para administradores e para a equipe comercial
-- (ex.: o sócio, que vê só o Comercial). O vendedor acessa a própria agenda
-- por um link individual, validado no servidor (o banco guarda só o resumo SHA-256 do link, nunca o link).
-- Não altera nenhuma tabela, função, assinatura, cobrança ou tela existente do TORQ AI.
-- Reverter: bloco "REVERTER" no fim do arquivo.
begin;

-- 1. Vendedores
create table if not exists public.sales_reps (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  phone text check (phone is null or char_length(phone) <= 30),
  notes text check (notes is null or char_length(notes) <= 500),
  active boolean not null default true,
  token_hash text unique check (token_hash is null or token_hash ~ '^[0-9a-f]{64}$'),
  token_expires_at timestamptz,
  demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Sistemas / produtos para apresentar (TORQ AI, VITRIX, KONTIVA...)
create table if not exists public.sales_products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  description text check (description is null or char_length(description) <= 300),
  link text check (link is null or (char_length(link) <= 500 and link ~ '^https://')),
  active boolean not null default true,
  sort integer not null default 0,
  demo boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2b. Negócios: uma empresa no funil de vendas, com a etapa atual
create table if not exists public.sales_deals (
  id uuid primary key default gen_random_uuid(),
  rep_id uuid references public.sales_reps (id) on delete set null,
  business_name text not null check (char_length(business_name) between 2 and 160),
  contact_name text check (contact_name is null or char_length(contact_name) <= 120),
  contact_phone text check (contact_phone is null or char_length(contact_phone) <= 30),
  address text check (address is null or char_length(address) <= 240),
  city text check (city is null or char_length(city) <= 80),
  maps_url text check (maps_url is null or (char_length(maps_url) <= 500 and maps_url ~ '^https://')),
  stage text not null default 'new' check (stage in ('new', 'visited', 'negotiating', 'analysis', 'follow_up', 'won', 'lost')),
  stage_changed_at timestamptz not null default now(),
  product_ids uuid[] not null default '{}',
  notes text check (notes is null or char_length(notes) <= 2000),
  demo_at timestamptz,
  proposal_at timestamptz,
  -- Venda concretada (só com contratação confirmada)
  won_at timestamptz,
  won_rep_id uuid references public.sales_reps (id) on delete set null,
  won_product_id uuid references public.sales_products (id) on delete set null,
  won_plan text check (won_plan is null or char_length(won_plan) <= 120),
  won_amount numeric(14, 0) check (won_amount is null or won_amount >= 0),
  -- Perdido
  lost_at timestamptz,
  lost_reason text check (lost_reason is null or char_length(lost_reason) <= 500),
  demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (stage <> 'won' or won_at is not null),
  check (stage <> 'lost' or (lost_at is not null and lost_reason is not null))
);
create index if not exists sales_deals_stage_idx on public.sales_deals (stage, rep_id);
create index if not exists sales_deals_rep_idx on public.sales_deals (rep_id, updated_at desc);

-- 2c. Histórico do negócio: mudanças de etapa, demonstrações, propostas (nada é apagado)
create table if not exists public.sales_deal_log (
  id bigint generated always as identity primary key,
  deal_id uuid not null references public.sales_deals (id) on delete cascade,
  visit_id uuid,
  actor text not null check (actor in ('admin', 'rep')),
  actor_name text check (actor_name is null or char_length(actor_name) <= 120),
  from_stage text,
  to_stage text,
  detail text check (detail is null or char_length(detail) <= 2000),
  created_at timestamptz not null default now()
);
create index if not exists sales_deal_log_deal_idx on public.sales_deal_log (deal_id, created_at);

-- 3. Visitas e contatos (cada retorno é uma atividade nova, ligada à anterior; nada é sobrescrito)
create table if not exists public.sales_visits (
  id uuid primary key default gen_random_uuid(),
  rep_id uuid not null references public.sales_reps (id) on delete restrict,
  deal_id uuid references public.sales_deals (id) on delete cascade,
  parent_id uuid references public.sales_visits (id) on delete set null,
  root_id uuid,
  kind text not null default 'visit' check (kind in ('visit', 'call', 'whatsapp')),
  business_name text not null check (char_length(business_name) between 2 and 160),
  contact_name text check (contact_name is null or char_length(contact_name) <= 120),
  contact_phone text check (contact_phone is null or char_length(contact_phone) <= 30),
  address text check (address is null or char_length(address) <= 240),
  city text check (city is null or char_length(city) <= 80),
  maps_url text check (maps_url is null or (char_length(maps_url) <= 500 and maps_url ~ '^https://')),
  scheduled_at timestamptz not null,
  product_ids uuid[] not null default '{}',
  instructions text check (instructions is null or char_length(instructions) <= 1000),
  status text not null default 'scheduled' check (status in ('scheduled', 'done', 'not_done', 'canceled')),
  interest text check (interest is null or interest in ('high', 'medium', 'low', 'none')),
  result_notes text check (result_notes is null or char_length(result_notes) <= 2000),
  reported_at timestamptz,
  -- O que foi feito no contato (diferente de venda fechada)
  did_demo boolean not null default false,
  sent_proposal boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists sales_visits_rep_idx on public.sales_visits (rep_id, scheduled_at);
create index if not exists sales_visits_date_idx on public.sales_visits (scheduled_at);
create index if not exists sales_visits_root_idx on public.sales_visits (root_id);
create index if not exists sales_visits_deal_idx on public.sales_visits (deal_id, scheduled_at);

-- 4. Histórico de cada atividade (criada, reprogramada, registrada): nunca se perde uma observação
create table if not exists public.sales_visit_log (
  id bigint generated always as identity primary key,
  visit_id uuid not null references public.sales_visits (id) on delete cascade,
  actor text not null check (actor in ('admin', 'rep')),
  actor_name text check (actor_name is null or char_length(actor_name) <= 120),
  action text not null check (action in ('created', 'rescheduled', 'reported', 'edited', 'canceled', 'follow_up', 'closed')),
  detail text check (detail is null or char_length(detail) <= 2000),
  created_at timestamptz not null default now()
);
create index if not exists sales_visit_log_visit_idx on public.sales_visit_log (visit_id, created_at);

-- 5. Equipe comercial (login próprio que vê só o Comercial, sem acesso ao resto do admin)
create table if not exists public.sales_staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  created_at timestamptz not null default now()
);

create or replace function public.is_sales_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() or exists (select 1 from public.sales_staff where user_id = auth.uid());
$$;
revoke all on function public.is_sales_staff() from public, anon;
grant execute on function public.is_sales_staff() to authenticated;

-- 6. Clientes fechados (contratos) com dia de vencimento
create table if not exists public.sales_clients (
  id uuid primary key default gen_random_uuid(),
  business_name text not null check (char_length(business_name) between 2 and 160),
  contact_name text check (contact_name is null or char_length(contact_name) <= 120),
  contact_phone text check (contact_phone is null or char_length(contact_phone) <= 30),
  city text check (city is null or char_length(city) <= 80),
  product_id uuid references public.sales_products (id) on delete set null,
  plan text check (plan is null or char_length(plan) <= 120),
  amount numeric(14, 0) not null default 0 check (amount >= 0),
  start_date date not null default current_date,
  due_day smallint not null check (due_day between 1 and 31),
  status text not null default 'active' check (status in ('active', 'paused', 'canceled')),
  rep_id uuid references public.sales_reps (id) on delete set null,
  deal_id uuid references public.sales_deals (id) on delete set null,
  visit_id uuid references public.sales_visits (id) on delete set null,
  notes text check (notes is null or char_length(notes) <= 1000),
  demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists sales_clients_status_idx on public.sales_clients (status, due_day);

-- 7. Pagamentos mensais dos clientes fechados (um por mês; marcar e desmarcar)
create table if not exists public.sales_client_payments (
  id bigint generated always as identity primary key,
  client_id uuid not null references public.sales_clients (id) on delete cascade,
  period date not null check (extract(day from period) = 1),
  amount numeric(14, 0) not null default 0 check (amount >= 0),
  paid_at timestamptz not null default now(),
  note text check (note is null or char_length(note) <= 300),
  unique (client_id, period)
);

-- Acesso: administradores e equipe comercial (o vendedor é atendido pelo servidor, depois de conferir o link)
alter table public.sales_staff enable row level security;
alter table public.sales_clients enable row level security;
alter table public.sales_client_payments enable row level security;
drop policy if exists "sales_staff_read" on public.sales_staff;
create policy "sales_staff_read" on public.sales_staff for select to authenticated using (public.is_sales_staff());
drop policy if exists "sales_staff_admin" on public.sales_staff;
create policy "sales_staff_admin" on public.sales_staff for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "sales_clients_team" on public.sales_clients;
create policy "sales_clients_team" on public.sales_clients for all to authenticated using (public.is_sales_staff()) with check (public.is_sales_staff());
drop policy if exists "sales_client_payments_team" on public.sales_client_payments;
create policy "sales_client_payments_team" on public.sales_client_payments for all to authenticated using (public.is_sales_staff()) with check (public.is_sales_staff());

alter table public.sales_deals enable row level security;
alter table public.sales_deal_log enable row level security;
drop policy if exists "sales_deals_team" on public.sales_deals;
create policy "sales_deals_team" on public.sales_deals for all to authenticated using (public.is_sales_staff()) with check (public.is_sales_staff());
drop policy if exists "sales_deal_log_team" on public.sales_deal_log;
create policy "sales_deal_log_team" on public.sales_deal_log for all to authenticated using (public.is_sales_staff()) with check (public.is_sales_staff());
alter table public.sales_reps enable row level security;
alter table public.sales_products enable row level security;
alter table public.sales_visits enable row level security;
alter table public.sales_visit_log enable row level security;
drop policy if exists "sales_reps_team" on public.sales_reps;
create policy "sales_reps_team" on public.sales_reps for all to authenticated using (public.is_sales_staff()) with check (public.is_sales_staff());
drop policy if exists "sales_products_team" on public.sales_products;
create policy "sales_products_team" on public.sales_products for all to authenticated using (public.is_sales_staff()) with check (public.is_sales_staff());
drop policy if exists "sales_visits_team" on public.sales_visits;
create policy "sales_visits_team" on public.sales_visits for all to authenticated using (public.is_sales_staff()) with check (public.is_sales_staff());
drop policy if exists "sales_visit_log_team" on public.sales_visit_log;
create policy "sales_visit_log_team" on public.sales_visit_log for all to authenticated using (public.is_sales_staff()) with check (public.is_sales_staff());

commit;

-- REVERTER (só se precisar desfazer):
-- begin;
-- drop table if exists public.sales_client_payments;
-- drop table if exists public.sales_clients;
-- drop table if exists public.sales_visit_log;
-- drop table if exists public.sales_visits;
-- drop table if exists public.sales_deal_log;
-- drop table if exists public.sales_deals;
-- drop table if exists public.sales_products;
-- drop table if exists public.sales_reps;
-- drop function if exists public.is_sales_staff();
-- drop table if exists public.sales_staff;
-- commit;
