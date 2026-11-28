-- TORQ AI — verificação ANTES da migração 13 (somente leitura: não altera nada)
-- Cada linha deve mostrar "OK". Se alguma mostrar "ATENÇÃO", pare e me envie o print.
select item, case when ok then 'OK' else 'ATENÇÃO' end as resultado, detalhe from (
  select 1 ord, 'Migração 12 aplicada (função usage_begin existe)' item,
         exists (select 1 from pg_proc where proname = 'usage_begin' and pronamespace = 'public'::regnamespace) ok, '' detalhe
  union all select 2, 'Migração 13 ainda não aplicada',
         not exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'workshop_invites'), ''
  union all select 3, 'Regras a substituir existem com o nome esperado (7)',
         (select count(*) from pg_policies where schemaname = 'public' and policyname in
           ('conversations_insert_own','messages_insert_own','usage_insert_own','clients_delete','shop_vehicles_delete','service_orders_delete','appointments_delete')) = 7,
         (select count(*)::text from pg_policies where schemaname = 'public' and policyname in
           ('conversations_insert_own','messages_insert_own','usage_insert_own','clients_delete','shop_vehicles_delete','service_orders_delete','appointments_delete')) || ' de 7'
  union all select 4, 'Nenhuma outra regra de gravação nessas tabelas',
         (select count(*) from pg_policies where schemaname = 'public'
            and tablename in ('conversations','messages','usage_events') and cmd in ('INSERT','ALL')) = 3, ''
  union all select 5, 'Funções a substituir existem',
         (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('can_write_workshop','workshop_add_member')) = 2, ''
  union all select 6, 'Coluna created_at na equipe existe',
         exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'workshop_members' and column_name = 'created_at'), ''
) v order by ord;

-- Quem será afetado (informativo):
select 'Oficinas com funcionários acima do limite do plano (ficarão só leitura)' item,
       count(*)::text total
from (select w.id from public.workshops w
      join public.profiles pr on pr.id = w.owner_id join public.plans p on p.id = pr.plan_id
      join public.workshop_members m on m.workshop_id = w.id and m.role = 'staff'
      group by w.id, p.max_team_members having count(*) > greatest(coalesce(p.max_team_members,1) - 1, 0)) x
union all
select 'Contas sem plano (não poderão iniciar consultas pela API; o app já bloqueava)', count(*)::text
from public.profiles where plan_id = 'free'
union all select 'Clientes', count(*)::text from public.clients
union all select 'Ordens de serviço', count(*)::text from public.service_orders
union all select 'Veículos da oficina', count(*)::text from public.shop_vehicles
union all select 'Conversas', count(*)::text from public.conversations
union all select 'Assinaturas', count(*)::text from public.subscriptions;
