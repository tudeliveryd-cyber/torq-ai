-- 39: Instalação própria (ex.: o Caixa da própria Tu Delivery).
-- O cliente aparece no Painel Comercial e fica ativo, mas sem mensalidade, cobrança, comissão, teste ou bloqueio automático.
alter table public.sales_clients add column if not exists own_install boolean not null default false;
