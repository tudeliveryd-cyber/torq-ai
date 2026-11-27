-- =====================================================================
-- TORQ AI — auditoria de segurança do banco (somente leitura)
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- Não altera nada. Compare cada resultado com o "esperado".
-- =====================================================================

-- 1. Tabelas públicas SEM Row Level Security        (esperado: nenhuma linha)
select 'SEM RLS' as alerta, c.relname as tabela
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;

-- 2. Tabelas e quantidade de regras (policies)       (esperado: todas com RLS; billing/admins com poucas regras)
select c.relname as tabela, c.relrowsecurity as rls, count(p.polname) as regras
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
left join pg_policy p on p.polrelid = c.oid
where n.nspname = 'public' and c.relkind = 'r'
group by c.relname, c.relrowsecurity
order by c.relname;

-- 3. Buckets do Storage                              (esperado: attachments com public = false)
select id, name, public, file_size_limit from storage.buckets;

-- 4. Funções SECURITY DEFINER sem search_path fixo    (esperado: nenhuma linha)
select 'SEM search_path' as alerta, p.proname as funcao
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosecdef
  and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) cfg where cfg like 'search_path=%');

-- 5. Funções que visitantes (anon) podem executar     (esperado: apenas funções de leitura pública,
--    submit_support_ticket e as auxiliares de RLS; nenhuma admin_* nem billing_run_daily)
select p.proname as funcao
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
order by 1;

-- 6. Funções administrativas executáveis por anon    (esperado: nenhuma linha)
select 'ADMIN ABERTA' as alerta, p.proname
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and (p.proname like 'admin\_%' or p.proname = 'billing_run_daily')
  and has_function_privilege('anon', p.oid, 'execute');

-- 7. Administradores cadastrados                     (esperado: só as pessoas da sua equipe)
select u.email, a.created_at from public.admins a join auth.users u on u.id = a.user_id;

-- 8. Colunas de plano protegidas                     (esperado: false — o usuário não altera o próprio plano)
select has_column_privilege('authenticated', 'public.profiles', 'plan_id', 'UPDATE') as usuario_altera_plano,
       has_column_privilege('authenticated', 'public.profiles', 'suspended', 'UPDATE') as usuario_altera_suspensao;
