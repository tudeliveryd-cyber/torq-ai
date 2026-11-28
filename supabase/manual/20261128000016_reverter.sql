-- Reverte a migração 16 (especialidades). Remove apenas as colunas e funções novas e devolve o
-- cadastro (handle_new_user) à versão da migração 11. Contas, oficinas, planos, assinaturas,
-- cobranças, segmento e veículos não são tocados.
begin;
drop function if exists public.set_member_specialties(uuid, uuid, text[]);
drop function if exists public.set_workshop_specialties(uuid, text[]);
drop function if exists public.set_my_specialties(text[]);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_locale text := 'pt';
  v_type public.account_type := 'mechanic';
  v_segment text := 'light';
begin
  if meta ->> 'locale' = 'es' then v_locale := 'es'; end if;
  if meta ->> 'account_type' = 'workshop' then v_type := 'workshop'; end if;
  if meta ->> 'segment' = 'heavy' then v_segment := 'heavy'; end if;

  insert into public.profiles (id, full_name, account_type, locale, segment)
  values (new.id, left(coalesce(meta ->> 'full_name', meta ->> 'name', ''), 120), v_type, v_locale, v_segment);
  return new;
end;
$$;

alter table public.workshop_members drop constraint if exists workshop_members_specialties_valid;
alter table public.workshop_members drop column if exists specialties;
alter table public.workshops drop constraint if exists workshops_specialties_valid;
alter table public.workshops drop column if exists specialties;
alter table public.profiles drop constraint if exists profiles_specialties_valid;
alter table public.profiles drop column if exists specialties_confirmed_at;
alter table public.profiles drop column if exists specialties;
drop function if exists public.valid_specialties(text[]);
commit;
