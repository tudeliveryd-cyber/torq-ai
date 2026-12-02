-- Migração 35 · Comercial (Painel Araújo Tech): pedidos de sistema personalizado
-- Depois de uma reunião/visita, o dono, o sócio ou o vendedor descreve o sistema que o cliente quer
-- e anexa fotos (desenho, papel, print). A equipe analisa e registra o orçamento.
-- Cria 2 tabelas novas e um local privado para as fotos. Não apaga nem altera dados existentes.
-- Também guarda o link do orçamento para o cliente aprovar (só o resumo do código fica no banco).
-- Pode rodar de novo sem problema (se já rodou a versão anterior desta migração, rode de novo).

begin;

create table if not exists public.sales_custom_requests (
  id uuid primary key default gen_random_uuid(),
  business_name text not null check (char_length(business_name) between 2 and 160),
  contact_name text check (contact_name is null or char_length(contact_name) <= 120),
  contact_phone text check (contact_phone is null or char_length(contact_phone) <= 30),
  description text not null check (char_length(description) between 5 and 5000),
  status text not null default 'new' check (status in ('new', 'analyzing', 'quoted', 'won', 'lost')),
  quote_amount numeric(14, 0) check (quote_amount is null or quote_amount >= 0),
  quote_notes text check (quote_notes is null or char_length(quote_notes) <= 2000),
  deal_id uuid references public.sales_deals (id) on delete set null,
  visit_id uuid references public.sales_visits (id) on delete set null,
  task_id uuid references public.sales_owner_tasks (id) on delete set null,
  rep_id uuid references public.sales_reps (id) on delete set null,
  author_name text check (author_name is null or char_length(author_name) <= 120),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Link do orçamento para o cliente (aprovar ou recusar)
alter table public.sales_custom_requests add column if not exists share_hash text unique;
alter table public.sales_custom_requests add column if not exists share_expires_at timestamptz;
alter table public.sales_custom_requests add column if not exists client_decision text check (client_decision is null or client_decision in ('approved', 'rejected'));
alter table public.sales_custom_requests add column if not exists client_decided_at timestamptz;
alter table public.sales_custom_requests add column if not exists client_name text check (client_name is null or char_length(client_name) <= 120);
alter table public.sales_custom_requests add column if not exists client_comment text check (client_comment is null or char_length(client_comment) <= 1000);
alter table public.sales_custom_requests add column if not exists quote_days integer check (quote_days is null or quote_days between 1 and 365);

create index if not exists sales_custom_requests_created_idx on public.sales_custom_requests (created_at desc);
create index if not exists sales_custom_requests_visit_idx on public.sales_custom_requests (visit_id);
create index if not exists sales_custom_requests_task_idx on public.sales_custom_requests (task_id);

create table if not exists public.sales_custom_request_photos (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.sales_custom_requests (id) on delete cascade,
  storage_path text not null unique check (char_length(storage_path) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists sales_custom_request_photos_req_idx on public.sales_custom_request_photos (request_id);

alter table public.sales_custom_requests enable row level security;
alter table public.sales_custom_request_photos enable row level security;
drop policy if exists "sales_custom_requests_team" on public.sales_custom_requests;
create policy "sales_custom_requests_team" on public.sales_custom_requests for all to authenticated
  using (public.is_sales_staff()) with check (public.is_sales_staff());
drop policy if exists "sales_custom_request_photos_team" on public.sales_custom_request_photos;
create policy "sales_custom_request_photos_team" on public.sales_custom_request_photos for all to authenticated
  using (public.is_sales_staff()) with check (public.is_sales_staff());

-- Fotos: local privado (só a equipe do Comercial vê; o vendedor envia pelo servidor, com o link dele)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sales-custom', 'sales-custom', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "sales_custom_select" on storage.objects;
create policy "sales_custom_select" on storage.objects for select to authenticated
  using (bucket_id = 'sales-custom' and public.is_sales_staff());
drop policy if exists "sales_custom_insert" on storage.objects;
create policy "sales_custom_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'sales-custom' and public.is_sales_staff());
drop policy if exists "sales_custom_delete" on storage.objects;
create policy "sales_custom_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'sales-custom' and public.is_sales_staff());

commit;

-- REVERTER (só se precisar desfazer; apaga os pedidos):
-- drop policy if exists "sales_custom_select" on storage.objects;
-- drop policy if exists "sales_custom_insert" on storage.objects;
-- drop policy if exists "sales_custom_delete" on storage.objects;
-- drop table if exists public.sales_custom_request_photos;
-- drop table if exists public.sales_custom_requests;
