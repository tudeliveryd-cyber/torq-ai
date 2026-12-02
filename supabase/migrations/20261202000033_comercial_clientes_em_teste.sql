-- Migração 33 · Comercial (Painel Araújo Tech): clientes em teste
-- Cliente em teste fica fora da cobrança, dos lembretes e do bloqueio até alguém tocar em "Terminar teste":
-- aí coloca o valor, a 1ª mensalidade é cobrada no dia e a 2ª vence 30 dias depois.
-- Só adiciona uma coluna (vazia = não está em teste). Não apaga nem altera dados existentes.

begin;

alter table public.sales_clients add column if not exists trial_until date;

commit;

-- REVERTER (só se precisar desfazer):
-- alter table public.sales_clients drop column if exists trial_until;
