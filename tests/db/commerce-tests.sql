\set VERBOSITY terse
-- Testes da Etapa 5: assinaturas, administração, oficina, suporte e registros
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'admin@t', '{"full_name":"Admin"}'),
  ('c0000000-0000-0000-0000-000000000001', 'cli@t', '{"full_name":"Cliente"}'),
  ('d0000000-0000-0000-0000-000000000001', 'dono@t', '{"full_name":"Dono Oficina","account_type":"mechanic"}'),
  ('e0000000-0000-0000-0000-000000000001', 'func@t', '{"full_name":"Funcionário"}'),
  ('f0000000-0000-0000-0000-000000000001', 'outro@t', '{"full_name":"Outra Oficina"}');
insert into public.admins (user_id) values ('a0000000-0000-0000-0000-000000000001');

-- ---------- Assinatura: pedido -> pagamento -> ativo ----------
set role authenticated;
set request.jwt.claim.sub = 'c0000000-0000-0000-0000-000000000001';
select 'C1 pedido de assinatura' as t, public.subscription_request('plus', 'month') is not null;
select 'C2 cobrança pendente com o preço do plano' as t, amount, status from public.payments;
-- usuário não pode confirmar o próprio pagamento
select public.admin_record_payment((select id from public.payments limit 1), 'transfer');
-- usuário não pode mudar o próprio plano nem a assinatura diretamente
update public.subscriptions set status = 'active';
select 'C3 continua pendente e plano gratuito' as t, (select status from public.subscriptions), (select plan_id from public.profiles);
-- usuário não consegue ver métricas administrativas
select public.admin_metrics();

set request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000001';
select public.admin_record_payment((select id from public.payments where status = 'pending' limit 1), 'transfer', 'COMPROVANTE-123');
reset role;
select 'C4 pagamento confirmado ativa o plano' as t, s.status, p.plan_id, (s.current_period_end - s.current_period_start) as periodo
  from public.subscriptions s join public.profiles p on p.id = s.user_id where s.user_id = 'c0000000-0000-0000-0000-000000000001';

-- ---------- Renovação, atraso, bloqueio e reativação ----------
update public.subscriptions set current_period_start = now() - interval '28 days', current_period_end = now() + interval '2 days'
  where user_id = 'c0000000-0000-0000-0000-000000000001';
select 'C5 rotina cria cobrança de renovação' as t, public.billing_run_daily()->>'renewal_charges';
update public.subscriptions set current_period_end = now() - interval '1 day' where user_id = 'c0000000-0000-0000-0000-000000000001';
select 'C6a vencida sem pagamento: em atraso' as t, public.billing_run_daily()->>'past_due';
select 'C6b plano mantido durante a carência' as t, plan_id from public.profiles where id = 'c0000000-0000-0000-0000-000000000001';
update public.subscriptions set current_period_end = now() - interval '10 days' where user_id = 'c0000000-0000-0000-0000-000000000001';
select 'C7a carência vencida: assinatura bloqueada' as t, public.billing_run_daily()->>'expired';
select 'C7b plano volta ao gratuito' as t, plan_id from public.profiles where id = 'c0000000-0000-0000-0000-000000000001';
set role authenticated;
set request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000001';
select public.admin_record_payment((select id from public.payments where status = 'pending' and kind = 'renewal' limit 1), 'qr');
reset role;
select 'C8 pagamento reativa a assinatura' as t, s.status, p.plan_id, s.current_period_end > now() + interval '27 days'
  from public.subscriptions s join public.profiles p on p.id = s.user_id
  where s.user_id = 'c0000000-0000-0000-0000-000000000001' and s.status = 'active';

-- ---------- Cancelamento pelo usuário ----------
set role authenticated;
set request.jwt.claim.sub = 'c0000000-0000-0000-0000-000000000001';
select public.subscription_cancel();
select 'C9 cancelamento agendado para o fim do período' as t, status, cancel_at_period_end from public.subscriptions where status = 'active';
select public.subscription_resume();
select 'C10 cancelamento desfeito' as t, cancel_at_period_end from public.subscriptions where status = 'active';
select 'C11 usuário vê o próprio histórico' as t, count(*) from public.payments;
set request.jwt.claim.sub = 'd0000000-0000-0000-0000-000000000001';
select 'C12 outro usuário não vê cobranças alheias' as t, count(*) from public.payments;

-- ---------- Administração ----------
set request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000001';
select 'A1 métricas do administrador' as t, (public.admin_metrics()->>'users_total')::int, public.admin_metrics()->'subscriptions_by_plan';
select 'A2 lista de usuários com e-mail' as t, count(*) from public.admin_list_users(null, 50, 0);
select public.admin_grant_plan('d0000000-0000-0000-0000-000000000001', 'business', 'month', 3, 'parceria piloto');
select 'A3 cortesia concede o plano' as t, plan_id from public.profiles where id = 'd0000000-0000-0000-0000-000000000001';
select public.admin_set_suspended('c0000000-0000-0000-0000-000000000001', true, 'teste');
select 'A4 suspensão registrada' as t, suspended from public.profiles where id = 'c0000000-0000-0000-0000-000000000001';
select public.admin_set_suspended('c0000000-0000-0000-0000-000000000001', false);
update public.plans set price_monthly_usd = 8.90 where id = 'plus';
select 'A5 administrador altera preço' as t, price_monthly_usd from public.plans where id = 'plus';
set request.jwt.claim.sub = 'c0000000-0000-0000-0000-000000000001';
update public.plans set price_monthly_usd = 0 where id = 'plus';
update public.profiles set suspended = false;
select 'A6 usuário comum não altera preço' as t, price_monthly_usd from public.plans where id = 'plus';
select public.admin_list_users(null, 10, 0);
select public.billing_run_daily();

-- ---------- Oficina ----------
set request.jwt.claim.sub = 'c0000000-0000-0000-0000-000000000001';
insert into public.workshops (name) values ('Plano PLUS não pode');
set request.jwt.claim.sub = 'd0000000-0000-0000-0000-000000000001';
insert into public.workshops (name, city) values ('Oficina Teste', 'Santa Rita');
select 'W1 oficina criada e dono na equipe' as t, (select count(*) from public.workshops), (select role from public.workshop_members);
select public.workshop_add_member('func@t');
select 'W2 funcionário adicionado' as t, count(*) from public.workshop_team();
insert into public.clients (workshop_id, name, phone) select id, 'João Cliente', '0981000000' from public.workshops;
insert into public.shop_vehicles (workshop_id, client_id, make, model, year, plate)
  select w.id, c.id, 'Toyota', 'Hilux', 2015, 'ABC123' from public.workshops w, public.clients c;
insert into public.service_orders (workshop_id, client_id, vehicle_id, complaint)
  select w.id, c.id, v.id, 'Barulho na suspensão' from public.workshops w, public.clients c, public.shop_vehicles v;
insert into public.service_orders (workshop_id, client_id, vehicle_id, complaint)
  select w.id, c.id, v.id, 'Revisão' from public.workshops w, public.clients c, public.shop_vehicles v;
insert into public.service_order_items (order_id, workshop_id, kind, description, quantity, unit_price)
  select o.id, o.workshop_id, 'labor', 'Mão de obra', 2, 150000 from public.service_orders o where number = 1;
insert into public.service_order_items (order_id, workshop_id, kind, description, quantity, unit_price)
  select o.id, o.workshop_id, 'part', 'Bieleta', 2, 85000 from public.service_orders o where number = 1;
select 'W3 numeração e total da OS' as t, number, total from public.service_orders order by number;
update public.service_orders set status = 'delivered' where number = 1;
select 'W4 OS entregue registra fechamento' as t, closed_at is not null from public.service_orders where number = 1;

set request.jwt.claim.sub = 'e0000000-0000-0000-0000-000000000001';
select 'W5 funcionário vê os dados da oficina' as t, (select count(*) from public.clients), (select count(*) from public.service_orders);
insert into public.appointments (workshop_id, client_id, title, starts_at, ends_at)
  select w.id, c.id, 'Alinhamento', now() + interval '1 day', now() + interval '1 day 1 hour' from public.workshops w, public.clients c;
select 'W6 funcionário agenda serviço' as t, count(*) from public.appointments;

set request.jwt.claim.sub = 'f0000000-0000-0000-0000-000000000001';
select 'W7 outra pessoa não vê nada da oficina' as t, (select count(*) from public.workshops), (select count(*) from public.clients),
  (select count(*) from public.service_orders), (select count(*) from public.appointments);
insert into public.clients (workshop_id, name) select id, 'invasor' from public.workshops;
reset role;
do $$ declare ws uuid; begin
  select id into ws from public.workshops limit 1;
  perform set_config('request.jwt.claim.sub', 'f0000000-0000-0000-0000-000000000001', false);
  set local role authenticated;
  insert into public.clients (workshop_id, name) values (ws, 'invasor');
exception when others then raise notice 'W8 bloqueado: %', sqlerrm; end $$;

-- Veículo de cliente de outra oficina não pode entrar numa OS
reset role;
select public.admin_grant_plan('f0000000-0000-0000-0000-000000000001', 'pro', 'month', 1) from (select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false)) x;
set role authenticated;
set request.jwt.claim.sub = 'f0000000-0000-0000-0000-000000000001';
insert into public.workshops (name) values ('Outra Oficina');
insert into public.clients (workshop_id, name) select id, 'Cliente da Outra' from public.workshops;
reset role;
do $$ declare ws2 uuid; v1 uuid; c2 uuid; begin
  select id into ws2 from public.workshops where name = 'Outra Oficina';
  select id into c2 from public.clients where name = 'Cliente da Outra';
  select id into v1 from public.shop_vehicles limit 1;
  perform set_config('request.jwt.claim.sub', 'f0000000-0000-0000-0000-000000000001', false);
  set local role authenticated;
  insert into public.service_orders (workshop_id, client_id, vehicle_id) values (ws2, c2, v1);
exception when others then raise notice 'W9 bloqueado: %', sqlerrm; end $$;

-- Plano PRO permite só 1 pessoa na equipe
set role authenticated;
set request.jwt.claim.sub = 'f0000000-0000-0000-0000-000000000001';
select public.workshop_add_member('cli@t');

-- Plano vencido: dados continuam legíveis, mas não editáveis
reset role;
update public.subscriptions set status = 'expired' where user_id = 'd0000000-0000-0000-0000-000000000001';
set role authenticated;
set request.jwt.claim.sub = 'd0000000-0000-0000-0000-000000000001';
insert into public.clients (workshop_id, name) select id, 'sem plano' from public.workshops;
select 'W10 sem plano: leitura mantida' as t, count(*) from public.clients;

-- Funcionário pode sair da oficina; não pode remover o dono
set request.jwt.claim.sub = 'e0000000-0000-0000-0000-000000000001';
delete from public.workshop_members where role = 'owner';
select 'W11a funcionário não remove o dono' as t, count(*) from public.workshop_members where role = 'owner';
delete from public.workshop_members where user_id = 'e0000000-0000-0000-0000-000000000001';
select 'W11b funcionário saiu e não vê mais a oficina' as t, (select count(*) from public.workshops), (select count(*) from public.clients);

-- ---------- Suporte e registros ----------
reset role;
set role anon;
select 'S1 visitante envia contato' as t, public.submit_support_ticket('Visitante', 'visit@t.com', 'support', 'Dúvida', 'Quero saber sobre planos.') is not null;
select public.submit_support_ticket('Visitante', 'visit@t.com', 'support', 'Dúvida 2', 'Mensagem repetida 2.');
select public.submit_support_ticket('Visitante', 'visit@t.com', 'support', 'Dúvida 3', 'Mensagem repetida 3.');
select public.submit_support_ticket('Visitante', 'visit@t.com', 'support', 'Dúvida 4', 'Mensagem repetida 4.');
select 'S2 visitante não lê chamados' as t, count(*) from public.support_tickets;
reset role;
set role authenticated;
set request.jwt.claim.sub = 'c0000000-0000-0000-0000-000000000001';
insert into public.app_events (level, source, message) values ('error', 'teste', 'falha simulada');
select 'S3 usuário comum não lê registros' as t, count(*) from public.app_events;
set request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000001';
select 'S4 administrador lê chamados e registros' as t, (select count(*) from public.support_tickets), (select count(*) from public.app_events);
reset role;
select 'S5 todas as tabelas com RLS' as t, count(*) from pg_tables where schemaname = 'public' and not rowsecurity;

-- ---------- Exclusão da própria conta ----------
reset role;
insert into auth.users (id, email) values ('99999999-0000-0000-0000-000000000001', 'del@t');
insert into public.vehicles (user_id, make, model, year, fuel, mileage) values ('99999999-0000-0000-0000-000000000001', 'Fiat', 'Uno', 2010, 'flex', 1000);
insert into public.payments (user_id, amount, status, paid_at) values ('99999999-0000-0000-0000-000000000001', 7.90, 'paid', now());
insert into public.payments (user_id, amount, status) values ('99999999-0000-0000-0000-000000000001', 7.90, 'pending');
set role authenticated;
set request.jwt.claim.sub = '99999999-0000-0000-0000-000000000001';
select public.delete_my_account('x');
select public.delete_my_account('DELETE');
reset role;
select 'D1 conta e dados removidos' as t, (select count(*) from auth.users where id = '99999999-0000-0000-0000-000000000001'),
  (select count(*) from public.vehicles where user_id = '99999999-0000-0000-0000-000000000001');
select 'D2 cobrança paga guardada sem vínculo; pendente apagada' as t, count(*) filter (where status = 'paid' and user_id is null),
  count(*) filter (where status = 'pending') from public.payments where customer_email = 'del@t';
set role anon;
select public.delete_my_account('DELETE');
reset role;
