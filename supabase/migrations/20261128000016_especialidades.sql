-- Migração 16 (E1): especialidades profissionais — motos, carros, caminhões e máquinas pesadas.
-- Decisões aprovadas: a especialidade orienta telas, experiência e IA; quem libera o acesso continua
-- sendo o plano (D15/D16). Tipos de conta (MECÂNICO/OFICINA), segmento, preços, assinaturas,
-- cobranças, limites e veículos existentes NÃO mudam. Contas existentes recebem uma conversão
-- generosa e um aviso para confirmar (D18). Especialidades na conta, na oficina e por membro (D17).
begin;

create or replace function public.valid_specialties(p text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is not null and cardinality(p) between 1 and 4
     and p <@ array['motos', 'carros', 'caminhoes', 'maquinas']::text[]
     and cardinality(p) = (select count(distinct x) from unnest(p) x);
$$;

-- 1) Conta (perfil)
alter table public.profiles add column if not exists specialties text[];
alter table public.profiles add column if not exists specialties_confirmed_at timestamptz;
update public.profiles
   set specialties = case when segment = 'heavy' then array['motos', 'carros', 'caminhoes', 'maquinas'] else array['motos', 'carros'] end
 where specialties is null;
alter table public.profiles alter column specialties set default array['motos', 'carros']::text[];
alter table public.profiles alter column specialties set not null;
alter table public.profiles drop constraint if exists profiles_specialties_valid;
alter table public.profiles add constraint profiles_specialties_valid check (public.valid_specialties(specialties));

-- 2) Oficina: começa com as especialidades da conta do responsável
alter table public.workshops add column if not exists specialties text[];
update public.workshops w
   set specialties = coalesce((select p.specialties from public.profiles p where p.id = w.owner_id), array['motos', 'carros'])
 where w.specialties is null;
alter table public.workshops alter column specialties set default array['motos', 'carros']::text[];
alter table public.workshops alter column specialties set not null;
alter table public.workshops drop constraint if exists workshops_specialties_valid;
alter table public.workshops add constraint workshops_specialties_valid check (public.valid_specialties(specialties));

-- 3) Membro da equipe: vazio = segue as especialidades da oficina
alter table public.workshop_members add column if not exists specialties text[];
alter table public.workshop_members drop constraint if exists workshop_members_specialties_valid;
alter table public.workshop_members add constraint workshop_members_specialties_valid check (specialties is null or public.valid_specialties(specialties));

-- 4) Cadastro: grava as especialidades escolhidas (ou as do segmento)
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
  v_spec text[];
begin
  if meta ->> 'locale' = 'es' then v_locale := 'es'; end if;
  if meta ->> 'account_type' = 'workshop' then v_type := 'workshop'; end if;
  if meta ->> 'segment' = 'heavy' then v_segment := 'heavy'; end if;
  if jsonb_typeof(meta -> 'specialties') = 'array' then
    select array_agg(distinct x) into v_spec from jsonb_array_elements_text(meta -> 'specialties') x;
  end if;
  if not coalesce(public.valid_specialties(v_spec), false) then
    v_spec := case when v_segment = 'heavy' then array['motos', 'carros', 'caminhoes', 'maquinas'] else array['motos', 'carros'] end;
  end if;

  insert into public.profiles (id, full_name, account_type, locale, segment, specialties, specialties_confirmed_at)
  values (new.id, left(coalesce(meta ->> 'full_name', meta ->> 'name', ''), 120), v_type, v_locale, v_segment, v_spec,
          case when jsonb_typeof(meta -> 'specialties') = 'array' then now() end);
  return new;
end;
$$;

-- 5) A própria conta escolhe/confirma as especialidades (não muda plano nem segmento)
create or replace function public.set_my_specialties(p_specialties text[])
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare v text[];
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = 'P0001'; end if;
  select array_agg(x order by array_position(array['motos', 'carros', 'caminhoes', 'maquinas'], x)) into v from (select distinct y as x from unnest(p_specialties) y) d;
  if not coalesce(public.valid_specialties(v), false) then raise exception 'invalid_specialties' using errcode = 'P0001'; end if;
  update public.profiles set specialties = v, specialties_confirmed_at = now() where id = (select auth.uid());
  return v;
end;
$$;

-- 6) O responsável define as especialidades da oficina e de cada membro (vazio = segue a oficina)
create or replace function public.set_workshop_specialties(p_workshop uuid, p_specialties text[])
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare v text[];
begin
  if not public.is_workshop_owner(p_workshop) then raise exception 'not_owner' using errcode = 'P0001'; end if;
  select array_agg(x order by array_position(array['motos', 'carros', 'caminhoes', 'maquinas'], x)) into v from (select distinct y as x from unnest(p_specialties) y) d;
  if not coalesce(public.valid_specialties(v), false) then raise exception 'invalid_specialties' using errcode = 'P0001'; end if;
  update public.workshops set specialties = v where id = p_workshop;
  return v;
end;
$$;

create or replace function public.set_member_specialties(p_workshop uuid, p_user uuid, p_specialties text[])
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare v text[];
begin
  if not public.is_workshop_owner(p_workshop) then raise exception 'not_owner' using errcode = 'P0001'; end if;
  if p_specialties is not null and cardinality(p_specialties) > 0 then
    select array_agg(x order by array_position(array['motos', 'carros', 'caminhoes', 'maquinas'], x)) into v from (select distinct y as x from unnest(p_specialties) y) d;
    if not coalesce(public.valid_specialties(v), false) then raise exception 'invalid_specialties' using errcode = 'P0001'; end if;
  end if;
  update public.workshop_members set specialties = v where workshop_id = p_workshop and user_id = p_user;
  if not found then raise exception 'user_not_found' using errcode = 'P0001'; end if;
  return v;
end;
$$;

revoke all on function public.set_my_specialties(text[]) from public, anon;
revoke all on function public.set_workshop_specialties(uuid, text[]) from public, anon;
revoke all on function public.set_member_specialties(uuid, uuid, text[]) from public, anon;
grant execute on function public.set_my_specialties(text[]) to authenticated;
grant execute on function public.set_workshop_specialties(uuid, text[]) to authenticated;
grant execute on function public.set_member_specialties(uuid, uuid, text[]) to authenticated;

commit;
