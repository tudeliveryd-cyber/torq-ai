-- Migração 15: cotação do dólar em Guaranis (somente exibição de preços).
-- Não altera preços, assinaturas, cobranças nem limites. As cobranças continuam com o valor original em US$.
begin;

alter table public.billing_settings
  add column if not exists pyg_per_usd numeric(12, 2) check (pyg_per_usd is null or pyg_per_usd between 1000 and 100000),
  add column if not exists pyg_rate_updated_at timestamptz;

-- Leitura pública só da cotação (o site mostra os preços sem login). As instruções de pagamento continuam restritas.
create or replace function public.pyg_rate()
returns table (pyg_per_usd numeric, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select b.pyg_per_usd, b.pyg_rate_updated_at from public.billing_settings b where b.id = 1;
$$;
revoke all on function public.pyg_rate() from public;
grant execute on function public.pyg_rate() to anon, authenticated;

commit;
