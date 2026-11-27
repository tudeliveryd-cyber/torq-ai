\set ON_ERROR_STOP 0
\set VERBOSITY terse
-- Dois usuários
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'a@test', '{"full_name":"Ana","account_type":"mechanic","locale":"es"}'),
  ('22222222-2222-2222-2222-222222222222', 'b@test', '{"full_name":"Bruno"}');

select 'T1 perfis criados' as t, full_name, account_type, locale, plan_id from public.profiles order by full_name;

-- Atua como Ana
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

insert into public.vehicles (make, model, year, fuel, mileage) values ('Toyota','Corolla',2019,'flex',84000);
select 'T2 Ana vê 1 veículo' as t, count(*) from public.vehicles;

-- Plano gratuito: 2º veículo deve falhar
insert into public.vehicles (make, model, year, fuel) values ('VW','Gol',2018,'flex');
select 'T3 continua 1 veículo' as t, count(*) from public.vehicles;

-- Tentar mudar o próprio plano deve falhar
update public.profiles set plan_id = 'workshop';
select 'T4 plano inalterado' as t, plan_id from public.profiles;
update public.profiles set full_name = 'Ana Souza';
select 'T5 nome alterado' as t, full_name from public.profiles;

-- Inserir veículo em nome de outro usuário deve falhar
insert into public.vehicles (user_id, make, model, year, fuel) values ('22222222-2222-2222-2222-222222222222','Fiat','Uno',2010,'flex');

insert into public.conversations (title, vehicle_id) select 'Falha cilindro 1', id from public.vehicles limit 1;
insert into public.messages (conversation_id, role, content) select id, 'user', 'P0301' from public.conversations;
insert into public.usage_events (kind) values ('assistant_reply');

-- Usuário não pode apagar o próprio uso
delete from public.usage_events;
select 'T6 uso não apagado' as t, count(*) from public.usage_events;

-- Atua como Bruno
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select 'T7 Bruno não vê dados da Ana' as t,
  (select count(*) from public.vehicles) v, (select count(*) from public.conversations) c,
  (select count(*) from public.messages) m, (select count(*) from public.usage_events) u;

-- Bruno não pode escrever mensagem na conversa da Ana
insert into public.messages (conversation_id, role, content)
  select id, 'user', 'invasão' from public.conversations;  -- não vê, 0 linhas
reset role;
set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
do $$ begin
  insert into public.messages (conversation_id, role, content)
  values ((select id from public.conversations limit 1), 'user', 'x');
exception when others then raise notice 'T8 bloqueado: %', sqlerrm; end $$;

-- Bruno cria veículo e tenta vincular conversa ao veículo da Ana
insert into public.vehicles (make, model, year, fuel) values ('Fiat','Uno',2010,'flex');
reset role;
do $$ declare ana_v uuid; begin
  select id into ana_v from public.vehicles where user_id = '11111111-1111-1111-1111-111111111111';
  perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
  set local role authenticated;
  insert into public.conversations (title, vehicle_id) values ('x', ana_v);
exception when others then raise notice 'T9 bloqueado: %', sqlerrm; end $$;

-- Anônimo não lê nada
set role anon;
select 'T10 anônimo' as t, (select count(*) from public.vehicles) v, (select count(*) from public.plans) planos;

-- Ana apaga o veículo: conversa permanece, sem veículo
reset role;
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
delete from public.vehicles;
select 'T11 conversa sem veículo' as t, title, vehicle_id from public.conversations;
-- Ana apaga a conversa: mensagens vão junto, uso permanece
delete from public.conversations;
select 'T12 após apagar' as t, (select count(*) from public.messages) m, (select count(*) from public.usage_events) u;
