-- Migração 36 · Comercial (Painel Araújo Tech): link do dono
-- Marca quem, na lista de Vendedores, é o dono ou sócio. O link dele funciona igual ao do vendedor
-- (visitas, reuniões, vendas, sistema personalizado), mas aparece como "Dono" no Painel.
-- Só acrescenta uma coluna; não apaga nem altera nenhum dado. Pode rodar de novo sem problema.

begin;

alter table public.sales_reps add column if not exists is_owner boolean not null default false;

commit;

-- REVERTER (só se precisar desfazer):
-- alter table public.sales_reps drop column if exists is_owner;
