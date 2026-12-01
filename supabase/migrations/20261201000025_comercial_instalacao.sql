-- Migração 25: Comercial — agendar a instalação depois da venda.
-- 1) Permite um novo tipo de atividade na agenda: 'install' (Instalação).
-- 2) Guarda no negócio a data em que a instalação foi feita.
-- Não apaga nem altera nenhum dado existente: só amplia uma regra e cria uma coluna vazia.

begin;

alter table public.sales_visits drop constraint if exists sales_visits_kind_check;
alter table public.sales_visits
  add constraint sales_visits_kind_check check (kind in ('visit', 'call', 'whatsapp', 'install'));

alter table public.sales_deals add column if not exists installed_at timestamptz;

commit;

-- REVERTER (só se precisar; antes, mude ou apague as atividades do tipo 'install'):
-- begin;
-- alter table public.sales_deals drop column if exists installed_at;
-- alter table public.sales_visits drop constraint if exists sales_visits_kind_check;
-- alter table public.sales_visits add constraint sales_visits_kind_check check (kind in ('visit', 'call', 'whatsapp'));
-- commit;
