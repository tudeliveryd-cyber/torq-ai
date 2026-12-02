\set VERBOSITY terse
-- Testes da migração 29 (Comercial): excluir sem perder, histórico de alterações, desfazer e visita extra.
-- Rodar depois de todas as migrações (ver tests/README.md). Cada linha deve terminar com "t".
insert into auth.users (id, email, raw_user_meta_data) values
  ('a2900000-0000-0000-0000-000000000001', 'adm29@t', '{"full_name":"Admin"}'),
  ('c2900000-0000-0000-0000-000000000001', 'cli29@t', '{"full_name":"Cliente TORQ"}');
insert into public.admins (user_id) values ('a2900000-0000-0000-0000-000000000001') on conflict do nothing;
insert into public.sales_reps (id, name) values ('b2900000-0000-0000-0000-000000000001', 'Vendedor 29');
insert into public.sales_deals (id, rep_id, business_name) values ('d2900000-0000-0000-0000-000000000001', 'b2900000-0000-0000-0000-000000000001', 'Taller 29');
insert into public.sales_visits (id, rep_id, deal_id, business_name, scheduled_at, instructions)
  values ('e2900000-0000-0000-0000-000000000001', 'b2900000-0000-0000-0000-000000000001', 'd2900000-0000-0000-0000-000000000001', 'Taller 29', '2026-12-05 12:00:00+00', 'Original');

select 'V1 visitas antigas: não excluídas e não extras' as t, deleted_at is null and unscheduled = false and amount is null from public.sales_visits where id = 'e2900000-0000-0000-0000-000000000001';

-- Mudar só updated_at não gera versão; mudar a data e as orientações gera uma versão com os campos
update public.sales_visits set updated_at = now() where id = 'e2900000-0000-0000-0000-000000000001';
update public.sales_visits set scheduled_at = '2026-12-06 15:00:00+00', instructions = 'Errado' where id = 'e2900000-0000-0000-0000-000000000001';
select 'V2 uma versão, com os campos alterados' as t, count(*) = 1 and min(changed::text) = '{instructions,scheduled_at}' from public.sales_visit_versions where visit_id = 'e2900000-0000-0000-0000-000000000001';

-- Excluir (marcar) também gera versão
update public.sales_visits set deleted_at = now(), deleted_by = 'Admin', delete_reason = 'teste' where id = 'e2900000-0000-0000-0000-000000000001';

-- Cliente comum do TORQ não vê versões nem consegue desfazer
set role authenticated;
set request.jwt.claim.sub = 'c2900000-0000-0000-0000-000000000001';
select 'V3 cliente comum não vê versões' as t, count(*) = 0 from public.sales_visit_versions;
\set ON_ERROR_STOP 0
select public.sales_visit_undo('e2900000-0000-0000-0000-000000000001');
insert into public.sales_visit_versions (visit_id, snapshot) values ('e2900000-0000-0000-0000-000000000001', '{}');
\set ON_ERROR_STOP 1
reset role;
select 'V4 cliente comum não mudou nada' as t, deleted_at is not null and (select count(*) from public.sales_visit_versions) = 2 from public.sales_visits where id = 'e2900000-0000-0000-0000-000000000001';

-- Admin: desfaz a exclusão, depois desfaz a edição (volta ao original)
set role authenticated;
set request.jwt.claim.sub = 'a2900000-0000-0000-0000-000000000001';
select 'V5 admin vê as versões' as t, count(*) = 2 from public.sales_visit_versions;
select 'V6 desfazer 1: volta a exclusão' as t, (public.sales_visit_undo('e2900000-0000-0000-0000-000000000001') -> 'changed') ? 'deleted_at';
reset role;
select 'V7 visita restaurada, edição mantida' as t, deleted_at is null and deleted_by is null and instructions = 'Errado' from public.sales_visits where id = 'e2900000-0000-0000-0000-000000000001';
set role authenticated;
set request.jwt.claim.sub = 'a2900000-0000-0000-0000-000000000001';
select 'V8 desfazer 2: volta a edição' as t, public.sales_visit_undo('e2900000-0000-0000-0000-000000000001') is not null;
reset role;
select 'V9 dados originais de volta' as t, instructions = 'Original' and scheduled_at = '2026-12-05 12:00:00+00' from public.sales_visits where id = 'e2900000-0000-0000-0000-000000000001';
select 'V10 cada desfazer também ficou guardado (marcado)' as t, count(*) filter (where by_undo) = 2 and count(*) filter (where undone_at is not null) = 2 from public.sales_visit_versions where visit_id = 'e2900000-0000-0000-0000-000000000001';
set role authenticated;
set request.jwt.claim.sub = 'a2900000-0000-0000-0000-000000000001';
select 'V11 nada mais para desfazer' as t, public.sales_visit_undo('e2900000-0000-0000-0000-000000000001') is null;
reset role;

-- Desfazer volta só os campos daquela alteração (não apaga o que mudou depois em outro campo)
update public.sales_visits set instructions = 'Mudança A' where id = 'e2900000-0000-0000-0000-000000000001';
update public.sales_visits set result_notes = 'Mudança B' where id = 'e2900000-0000-0000-0000-000000000001';
update public.sales_visit_versions set undone_at = now() where visit_id = 'e2900000-0000-0000-0000-000000000001' and 'result_notes' = any(changed) and undone_at is null;
set role authenticated;
set request.jwt.claim.sub = 'a2900000-0000-0000-0000-000000000001';
select public.sales_visit_undo('e2900000-0000-0000-0000-000000000001');
reset role;
select 'V12 só o campo da alteração voltou' as t, instructions = 'Original' and result_notes = 'Mudança B' from public.sales_visits where id = 'e2900000-0000-0000-0000-000000000001';

-- Visita extra com valor, e novas ações no histórico
insert into public.sales_visits (rep_id, deal_id, business_name, scheduled_at, status, reported_at, unscheduled, amount, result_notes)
  values ('b2900000-0000-0000-0000-000000000001', 'd2900000-0000-0000-0000-000000000001', 'Taller 29', now() - interval '1 hour', 'done', now(), true, 150000, 'Passou na loja');
insert into public.sales_visit_log (visit_id, actor, action) values ('e2900000-0000-0000-0000-000000000001', 'admin', 'deleted'), ('e2900000-0000-0000-0000-000000000001', 'admin', 'restored'), ('e2900000-0000-0000-0000-000000000001', 'admin', 'undone'), ('e2900000-0000-0000-0000-000000000001', 'admin', 'extra');
select 'V13 visita extra e novas ações aceitas' as t, (select count(*) from public.sales_visits where unscheduled and amount = 150000) = 1 and (select count(*) from public.sales_visit_log where action in ('deleted', 'restored', 'undone', 'extra')) = 4;
\set ON_ERROR_STOP 0
insert into public.sales_visits (rep_id, business_name, scheduled_at, amount) values ('b2900000-0000-0000-0000-000000000001', 'Negativo', now(), -1);
\set ON_ERROR_STOP 1
select 'V14 valor negativo recusado' as t, count(*) = 0 from public.sales_visits where business_name = 'Negativo';
