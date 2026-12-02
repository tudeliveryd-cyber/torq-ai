\set VERBOSITY terse
-- Testes da migração 34 (Comercial): Minha agenda. Cada pessoa vê e mexe só nos próprios compromissos.
-- Rodar depois de todas as migrações (ver tests/README.md). Cada linha deve terminar com "t".
insert into auth.users (id, email, raw_user_meta_data) values
  ('a3400000-0000-0000-0000-000000000001', 'adm34@t', '{"full_name":"Dono"}'),
  ('a3400000-0000-0000-0000-000000000002', 'socio34@t', '{"full_name":"Socio"}'),
  ('a3400000-0000-0000-0000-000000000003', 'cli34@t', '{"full_name":"Cliente TORQ"}');
insert into public.admins (user_id) values ('a3400000-0000-0000-0000-000000000001') on conflict do nothing;
insert into public.sales_staff (user_id, name) values ('a3400000-0000-0000-0000-000000000002', 'Socio');

set role authenticated;
set request.jwt.claim.sub = 'a3400000-0000-0000-0000-000000000001';
insert into public.sales_owner_tasks (title, starts_at) values ('Reunião do dono', '2026-12-05 12:00+00');
select 'M1 dono cria e vê o seu (user_id automático)' as t, count(*) = 1 and min(user_id::text) = 'a3400000-0000-0000-0000-000000000001' from public.sales_owner_tasks;

set request.jwt.claim.sub = 'a3400000-0000-0000-0000-000000000002';
insert into public.sales_owner_tasks (title, starts_at) values ('Ligação do sócio', '2026-12-05 13:00+00');
select 'M2 sócio vê só o dele' as t, count(*) = 1 and min(title) = 'Ligação do sócio' from public.sales_owner_tasks;
update public.sales_owner_tasks set title = 'mexido' where title = 'Reunião do dono';
\set ON_ERROR_STOP 0
insert into public.sales_owner_tasks (user_id, title, starts_at) values ('a3400000-0000-0000-0000-000000000001', 'Em nome do dono', now());
\set ON_ERROR_STOP 1

set request.jwt.claim.sub = 'a3400000-0000-0000-0000-000000000003';
select 'M3 cliente comum do TORQ não vê nada' as t, count(*) = 0 from public.sales_owner_tasks;
\set ON_ERROR_STOP 0
insert into public.sales_owner_tasks (title, starts_at) values ('Intruso', now());
\set ON_ERROR_STOP 1
reset role;
select 'M4 ninguém mexeu no compromisso do dono nem criou em nome dele' as t,
  (select count(*) from public.sales_owner_tasks) = 2 and exists (select 1 from public.sales_owner_tasks where title = 'Reunião do dono');
