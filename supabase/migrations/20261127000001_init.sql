-- =====================================================================
-- TORQ AI — Etapa 2: perfis, planos, garagem, conversas e uso
-- Execute no Supabase: SQL Editor > New query > cole este arquivo > Run
-- =====================================================================

-- ---------- Tipos ----------
create type public.account_type as enum ('driver', 'mechanic');
create type public.fuel_type as enum ('gasoline', 'ethanol', 'flex', 'diesel', 'cng', 'hybrid', 'electric');
create type public.message_role as enum ('user', 'assistant');

-- ---------- Função utilitária: updated_at ----------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- Planos ----------
create table public.plans (
  id text primary key,
  name text not null,
  price_usd numeric(10, 2) not null default 0,
  monthly_queries integer,          -- null = uso justo (sem limite fixo)
  max_vehicles integer,             -- null = ilimitado
  active boolean not null default true,
  sort_order integer not null default 0
);

insert into public.plans (id, name, price_usd, monthly_queries, max_vehicles, sort_order) values
  ('free',     'Gratuito',  0,     10,   1,    1),
  ('driver',   'Motorista', 7.90,  150,  5,    2),
  ('workshop', 'Oficina',   29.90, null, null, 3);

-- ---------- Perfis ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  account_type public.account_type not null default 'driver',
  locale text not null default 'pt' check (locale in ('pt', 'es')),
  plan_id text not null default 'free' references public.plans (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Cria o perfil automaticamente quando um usuário se cadastra.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_type public.account_type := 'driver';
  v_locale text := 'pt';
begin
  if meta ->> 'account_type' = 'mechanic' then v_type := 'mechanic'; end if;
  if meta ->> 'locale' = 'es' then v_locale := 'es'; end if;

  insert into public.profiles (id, full_name, account_type, locale)
  values (
    new.id,
    left(coalesce(meta ->> 'full_name', meta ->> 'name', ''), 120),
    v_type,
    v_locale
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Veículos ----------
create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  make text not null check (char_length(make) between 1 and 40),
  model text not null check (char_length(model) between 1 and 60),
  year integer not null check (year between 1950 and 2100),
  engine text check (engine is null or char_length(engine) <= 40),
  fuel public.fuel_type not null,
  mileage integer not null default 0 check (mileage between 0 and 3000000),
  plate text check (plate is null or char_length(plate) <= 12),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index vehicles_user_idx on public.vehicles (user_id, created_at desc);

create trigger vehicles_updated_at before update on public.vehicles
  for each row execute function public.set_updated_at();

-- Limite de veículos conforme o plano do usuário.
create or replace function public.enforce_vehicle_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max integer;
  v_count integer;
begin
  select p.max_vehicles into v_max
  from public.profiles pr
  join public.plans p on p.id = pr.plan_id
  where pr.id = new.user_id;

  if v_max is not null then
    select count(*) into v_count from public.vehicles where user_id = new.user_id;
    if v_count >= v_max then
      raise exception 'vehicle_limit' using errcode = 'P0001', hint = v_max::text;
    end if;
  end if;
  return new;
end;
$$;

create trigger vehicles_limit before insert on public.vehicles
  for each row execute function public.enforce_vehicle_limit();

-- ---------- Conversas ----------
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vehicle_id uuid references public.vehicles (id) on delete set null,
  title text not null default '' check (char_length(title) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index conversations_user_idx on public.conversations (user_id, updated_at desc);
create index conversations_vehicle_idx on public.conversations (vehicle_id, updated_at desc);

-- Impede vincular a conversa a um veículo de outra pessoa.
create or replace function public.check_conversation_vehicle()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.vehicle_id is not null and not exists (
    select 1 from public.vehicles v where v.id = new.vehicle_id and v.user_id = new.user_id
  ) then
    raise exception 'vehicle_not_owned' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger conversations_vehicle_check before insert or update of vehicle_id on public.conversations
  for each row execute function public.check_conversation_vehicle();

create trigger conversations_updated_at before update on public.conversations
  for each row execute function public.set_updated_at();

-- ---------- Mensagens ----------
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role public.message_role not null,
  content text not null check (char_length(content) between 1 and 40000),
  model text,
  created_at timestamptz not null default now()
);

create index messages_conversation_idx on public.messages (conversation_id, created_at);

-- Ao gravar uma mensagem, atualiza a data da conversa.
create or replace function public.touch_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations set updated_at = now() where id = new.conversation_id;
  return new;
end;
$$;

create trigger messages_touch_conversation after insert on public.messages
  for each row execute function public.touch_conversation();

-- ---------- Uso (contagem de consultas) ----------
create table public.usage_events (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('assistant_reply')),
  conversation_id uuid references public.conversations (id) on delete set null,
  created_at timestamptz not null default now()
);

create index usage_events_user_idx on public.usage_events (user_id, created_at desc);

-- =====================================================================
-- Segurança: Row Level Security
-- Cada usuário só enxerga e altera os próprios dados.
-- =====================================================================
alter table public.plans enable row level security;
alter table public.profiles enable row level security;
alter table public.vehicles enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.usage_events enable row level security;

-- Planos: leitura pública, sem escrita pelo app.
create policy "plans_read" on public.plans for select using (true);

-- Perfis
create policy "profiles_select_own" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "profiles_update_own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- O usuário não pode alterar o próprio plano: só nome, tipo de conta e idioma.
revoke update on public.profiles from authenticated, anon;
grant update (full_name, account_type, locale) on public.profiles to authenticated;

-- Veículos
create policy "vehicles_select_own" on public.vehicles for select to authenticated
  using (user_id = (select auth.uid()));
create policy "vehicles_insert_own" on public.vehicles for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "vehicles_update_own" on public.vehicles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "vehicles_delete_own" on public.vehicles for delete to authenticated
  using (user_id = (select auth.uid()));

-- Conversas
create policy "conversations_select_own" on public.conversations for select to authenticated
  using (user_id = (select auth.uid()));
create policy "conversations_insert_own" on public.conversations for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "conversations_update_own" on public.conversations for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "conversations_delete_own" on public.conversations for delete to authenticated
  using (user_id = (select auth.uid()));

-- Mensagens: só em conversas próprias. Mensagens não podem ser editadas.
create policy "messages_select_own" on public.messages for select to authenticated
  using (user_id = (select auth.uid()));
create policy "messages_insert_own" on public.messages for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id and c.user_id = (select auth.uid())
    )
  );
create policy "messages_delete_own" on public.messages for delete to authenticated
  using (user_id = (select auth.uid()));

-- Uso: o usuário pode ler e registrar o próprio uso, mas nunca apagar ou editar
-- (assim não consegue "zerar" o limite do plano).
create policy "usage_select_own" on public.usage_events for select to authenticated
  using (user_id = (select auth.uid()));
create policy "usage_insert_own" on public.usage_events for insert to authenticated
  with check (user_id = (select auth.uid()));
