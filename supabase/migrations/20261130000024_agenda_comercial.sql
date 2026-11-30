-- Migração 24: Agenda comercial da Araújo Tech (vendedores, sistemas a apresentar e visitas).
-- Só cria 4 tabelas novas, visíveis apenas para administradores. O vendedor acessa a própria agenda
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
  created_at timestamptz not null default now()
);

-- 3. Visitas e contatos (cada retorno é uma atividade nova, ligada à anterior; nada é sobrescrito)
create table if not exists public.sales_visits (
  id uuid primary key default gen_random_uuid(),
  rep_id uuid not null references public.sales_reps (id) on delete restrict,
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
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists sales_visits_rep_idx on public.sales_visits (rep_id, scheduled_at);
create index if not exists sales_visits_date_idx on public.sales_visits (scheduled_at);
create index if not exists sales_visits_root_idx on public.sales_visits (root_id);

-- 4. Histórico de cada atividade (criada, reprogramada, registrada): nunca se perde uma observação
create table if not exists public.sales_visit_log (
  id bigint generated always as identity primary key,
  visit_id uuid not null references public.sales_visits (id) on delete cascade,
  actor text not null check (actor in ('admin', 'rep')),
  action text not null check (action in ('created', 'rescheduled', 'reported', 'edited', 'canceled', 'follow_up')),
  detail text check (detail is null or char_length(detail) <= 2000),
  created_at timestamptz not null default now()
);
create index if not exists sales_visit_log_visit_idx on public.sales_visit_log (visit_id, created_at);

-- Só administradores (o vendedor é atendido pelo servidor, depois de conferir o link)
alter table public.sales_reps enable row level security;
alter table public.sales_products enable row level security;
alter table public.sales_visits enable row level security;
alter table public.sales_visit_log enable row level security;
drop policy if exists "sales_reps_admin" on public.sales_reps;
create policy "sales_reps_admin" on public.sales_reps for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "sales_products_admin" on public.sales_products;
create policy "sales_products_admin" on public.sales_products for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "sales_visits_admin" on public.sales_visits;
create policy "sales_visits_admin" on public.sales_visits for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "sales_visit_log_admin" on public.sales_visit_log;
create policy "sales_visit_log_admin" on public.sales_visit_log for all to authenticated using (public.is_admin()) with check (public.is_admin());

commit;

-- REVERTER (só se precisar desfazer):
-- begin;
-- drop table if exists public.sales_visit_log;
-- drop table if exists public.sales_visits;
-- drop table if exists public.sales_products;
-- drop table if exists public.sales_reps;
-- commit;
