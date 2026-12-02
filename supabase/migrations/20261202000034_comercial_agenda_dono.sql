-- Migração 34 · Comercial (Painel Araújo Tech): "Minha agenda" (agenda pessoal do dono e do sócio)
-- Cria uma tabela nova só para os compromissos pessoais de quem entra no Painel.
-- Cada pessoa vê e mexe só nos próprios compromissos (o sócio não vê os seus e você não vê os dele).
-- Não apaga nem altera nenhum dado existente.

begin;

create table if not exists public.sales_owner_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'meeting' check (kind in ('meeting', 'call', 'visit', 'task', 'reminder')),
  title text not null check (char_length(title) between 2 and 160),
  starts_at timestamptz not null,
  all_day boolean not null default false,
  contact_name text check (contact_name is null or char_length(contact_name) <= 120),
  contact_phone text check (contact_phone is null or char_length(contact_phone) <= 30),
  address text check (address is null or char_length(address) <= 300),
  notes text check (notes is null or char_length(notes) <= 1000),
  done_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists sales_owner_tasks_user_idx on public.sales_owner_tasks (user_id, starts_at);

alter table public.sales_owner_tasks enable row level security;

drop policy if exists "sales_owner_tasks_own" on public.sales_owner_tasks;
create policy "sales_owner_tasks_own" on public.sales_owner_tasks for all to authenticated
  using (public.is_sales_staff() and user_id = auth.uid())
  with check (public.is_sales_staff() and user_id = auth.uid());

grant select, insert, update, delete on public.sales_owner_tasks to authenticated;

commit;

-- REVERTER (só se precisar desfazer; apaga os compromissos pessoais):
-- drop table if exists public.sales_owner_tasks;
