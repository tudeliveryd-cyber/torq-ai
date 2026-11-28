-- =====================================================================
-- TORQ AI — permissões das tabelas para a API do Supabase
--
-- Projetos novos do Supabase não dão mais acesso automático às tabelas
-- para os papéis da API (anon, authenticated, service_role). Sem isto,
-- o site recebe "permission denied" ao ler pedidos, cobranças e outros dados.
-- Quem pode ver ou alterar cada linha continua definido pelas regras de
-- segurança (RLS), ativas em todas as tabelas.
-- Pode ser executado mais de uma vez sem efeito colateral.
-- =====================================================================

grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to anon, authenticated, service_role;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;

alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated, service_role;
alter default privileges in schema public grant usage, select on sequences to anon, authenticated, service_role;

-- O usuário só altera nome, tipo de conta e idioma do próprio perfil (nunca plano ou suspensão)
revoke update on public.profiles from authenticated, anon;
grant update (full_name, account_type, locale) on public.profiles to authenticated;
