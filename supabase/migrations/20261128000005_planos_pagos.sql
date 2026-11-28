-- =====================================================================
-- TORQ AI — somente planos pagos, foco em mecânicos e oficinas
--
-- 1. O antigo TORQ FREE deixa de ser vendido. O registro "free" continua
--    existindo apenas como estado interno de "conta sem plano ativo"
--    (aguardando pagamento): sem consultas, sem fotos, sem relatórios.
-- 2. TORQ PLUS (motorista) vira TORQ START (mecânico que está começando).
-- 3. Toda conta nova é profissional (mecânico/oficina).
-- Pode ser executado mais de uma vez sem efeito colateral.
-- =====================================================================

update public.plans
   set name = 'Sem plano',
       price_monthly_usd = 0,
       price_yearly_usd = 0,
       monthly_queries = 0,
       max_vehicles = 1,
       allow_media = false,
       allow_reports = false,
       allow_workshop = false,
       max_team_members = 1,
       active = false,
       sort_order = 0,
       description = 'Conta sem plano ativo (aguardando pagamento)'
 where id = 'free';

update public.plans
   set name = 'TORQ START',
       price_monthly_usd = 9.90,
       price_yearly_usd = 99.00,
       monthly_queries = 150,
       max_vehicles = null,
       allow_media = true,
       allow_reports = true,
       allow_workshop = false,
       max_team_members = 1,
       description = 'Para o mecânico que está começando'
 where id = 'plus';

update public.plans
   set description = 'Para mecânicos autônomos com mais movimento'
 where id = 'pro';

-- Contas profissionais por padrão (inclusive login com Google)
alter table public.profiles alter column account_type set default 'mechanic';
update public.profiles set account_type = 'mechanic' where account_type = 'driver';

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_locale text := 'pt';
begin
  if meta ->> 'locale' = 'es' then v_locale := 'es'; end if;

  insert into public.profiles (id, full_name, account_type, locale)
  values (
    new.id,
    left(coalesce(meta ->> 'full_name', meta ->> 'name', ''), 120),
    'mechanic',
    v_locale
  );
  return new;
end;
$$;
