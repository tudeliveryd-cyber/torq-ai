-- Migração 32: Painel Araújo Tech — valor a mais (ou a menos) no 1º vencimento.
-- No fechamento o vendedor cobra só a mensalidade; os dias até o dia de vencimento escolhido pelo cliente
-- são cobrados junto com a 1ª mensalidade (ex.: entrou dia 1º, vence dia 10 → 1ª mensalidade + 9 dias).
-- Negativo quando o dia escolhido cai antes de completar o mês (desconta os dias).
-- Não apaga nem altera dados existentes (começa em 0). Não mexe em nada fora do Comercial.

begin;

alter table public.sales_clients add column if not exists first_extra numeric(14, 0) not null default 0;

commit;

-- REVERTER (só se precisar desfazer):
-- alter table public.sales_clients drop column if exists first_extra;
