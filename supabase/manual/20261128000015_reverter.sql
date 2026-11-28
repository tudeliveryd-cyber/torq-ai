-- Reverte a migração 15 (cotação em Guaranis). Apenas remove a cotação; nenhum preço ou cobrança é afetado.
begin;
drop function if exists public.pyg_rate();
alter table public.billing_settings drop column if exists pyg_rate_updated_at, drop column if exists pyg_per_usd;
commit;
