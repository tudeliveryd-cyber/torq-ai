-- TORQ AI · 0009 · Novos preços (US$). Anual = 10 mensalidades (2 meses de desconto).
-- Assinaturas já ativas continuam com o valor combinado até a próxima renovação.
update public.plans set price_monthly_usd = 19.90, price_yearly_usd = 199 where id = 'plus';
update public.plans set price_monthly_usd = 39.90, price_yearly_usd = 399 where id = 'pro';
update public.plans set price_monthly_usd = 99.90, price_yearly_usd = 999 where id = 'business';
