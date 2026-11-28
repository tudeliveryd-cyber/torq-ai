-- TORQ AI — verificação ANTES da migração 14 (somente leitura: não altera nada)
-- Cada linha deve mostrar "OK". Se alguma mostrar "ATENÇÃO", pare e me envie o print.
select item, case when ok then 'OK' else 'ATENÇÃO' end as resultado from (
  select 1 ord, 'Migração 13 aplicada (tabela de convites existe)' item,
         exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'workshop_invites') ok
  union all select 2, 'Migração 14 ainda não aplicada',
         not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'usage_period_for')
  union all select 3, 'Função de consultas (usage_begin) existe',
         exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'usage_begin')
  union all select 4, 'Regra de exclusão de OS existe (service_orders_delete)',
         exists (select 1 from pg_policies where schemaname = 'public' and policyname = 'service_orders_delete')
  union all select 5, 'Coluna de início do período da assinatura existe',
         exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'subscriptions' and column_name = 'current_period_start')
) v order by ord;
