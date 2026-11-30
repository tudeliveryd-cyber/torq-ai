-- Migração 23: Admin — cadastros pendentes, contato do cliente, testes vencendo e acompanhamento.
-- Só cria 2 tabelas novas (visíveis apenas para administradores) e 2 funções de leitura para o Admin.
-- Não altera dados existentes, assinaturas, cobranças, planos nem telas dos clientes.
-- Reverter: bloco "REVERTER" no fim do arquivo.
begin;

-- ---------------------------------------------------------------------
-- 1. Cadastros pendentes (formulário "Novo cliente" salvo para terminar depois)
--    Nunca guarda senha. Só administradores leem e escrevem.
-- ---------------------------------------------------------------------
create table if not exists public.admin_customer_drafts (
  id uuid primary key default gen_random_uuid(),
  data jsonb not null default '{}'::jsonb,
  label text not null default '' check (char_length(label) <= 160),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint admin_customer_drafts_size check (pg_column_size(data) < 600000),
  constraint admin_customer_drafts_no_password check (not (data ? 'password'))
);
create index if not exists admin_customer_drafts_updated_idx on public.admin_customer_drafts (updated_at desc);
alter table public.admin_customer_drafts enable row level security;
drop policy if exists "admin_customer_drafts_admin" on public.admin_customer_drafts;
create policy "admin_customer_drafts_admin" on public.admin_customer_drafts for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- 2. Contato do cliente informado pelo administrador (WhatsApp para oferecer o plano)
-- ---------------------------------------------------------------------
create table if not exists public.admin_customer_contacts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  phone text check (phone is null or char_length(phone) <= 30),
  country text check (country is null or country in ('PY', 'BR', 'AR', 'UY', 'BO')),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.admin_customer_contacts enable row level security;
drop policy if exists "admin_customer_contacts_admin" on public.admin_customer_contacts;
create policy "admin_customer_contacts_admin" on public.admin_customer_contacts for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- 3. Acompanhamento: o que cada cliente já fez (só leitura, só administrador)
-- ---------------------------------------------------------------------
create or replace function public.admin_customer_progress(p_users uuid[])
returns table (
  user_id uuid, password_set boolean, last_sign_in_at timestamptz, workshop_name text, shop_complete boolean,
  has_logo boolean, clients bigint, vehicles bigint, diagnoses bigint, reports bigint
)
language plpgsql stable security definer set search_path = public, auth
as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return query
  select u.id,
         coalesce(u.encrypted_password, '') <> '',
         u.last_sign_in_at,
         w.name,
         (w.id is not null and coalesce(w.name, '') <> '' and coalesce(w.phone, '') <> '' and coalesce(w.city, '') <> ''),
         exists (select 1 from public.workshop_logos l where l.workshop_id = w.id),
         (select count(*) from public.clients c where c.workshop_id = w.id),
         (select count(*) from public.shop_vehicles sv where sv.workshop_id = w.id) + (select count(*) from public.vehicles v where v.user_id = u.id),
         (select count(*) from public.conversations cv where cv.user_id = u.id),
         (select count(*) from public.reports r where r.user_id = u.id)
  from auth.users u
  left join lateral (select * from public.workshops ws where ws.owner_id = u.id order by ws.created_at limit 1) w on true
  where u.id = any (p_users);
end $$;
revoke all on function public.admin_customer_progress(uuid[]) from public, anon;
grant execute on function public.admin_customer_progress(uuid[]) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Testes em andamento (plano de cortesia que termina sozinho) com dias restantes
-- ---------------------------------------------------------------------
create or replace function public.admin_trials()
returns table (
  user_id uuid, email text, full_name text, plan_id text, plan_name text, ends_at timestamptz,
  days_left integer, workshop_name text, phone text, country text, last_sign_in_at timestamptz, locale text
)
language plpgsql stable security definer set search_path = public, auth
as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return query
  select s.user_id, u.email::text, p.full_name, s.plan_id, pl.name, s.current_period_end,
         greatest(0, ceil(extract(epoch from (s.current_period_end - now())) / 86400))::integer,
         w.name, coalesce(nullif(ct.phone, ''), w.phone), coalesce(ct.country, w.country), u.last_sign_in_at, p.locale::text
  from public.subscriptions s
  join auth.users u on u.id = s.user_id
  left join public.profiles p on p.id = s.user_id
  left join public.plans pl on pl.id = s.plan_id
  left join lateral (select * from public.workshops ws where ws.owner_id = s.user_id order by ws.created_at limit 1) w on true
  left join public.admin_customer_contacts ct on ct.user_id = s.user_id
  where s.provider = 'courtesy' and s.cancel_at_period_end and s.status = 'active'
  order by s.current_period_end;
end $$;
revoke all on function public.admin_trials() from public, anon;
grant execute on function public.admin_trials() to authenticated;

commit;

-- REVERTER (só se precisar desfazer):
-- begin;
-- drop function if exists public.admin_trials();
-- drop function if exists public.admin_customer_progress(uuid[]);
-- drop table if exists public.admin_customer_contacts;
-- drop table if exists public.admin_customer_drafts;
-- commit;
