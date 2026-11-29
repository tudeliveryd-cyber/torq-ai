P="psql -h /tmp -p 5499 -U postgres -X -q -d e2e"
$P -c "truncate auth.users cascade" -c "truncate public.support_tickets, public.app_events" \
   -c "update public.billing_settings set payment_instructions = '', grace_days = 7, renewal_notice_days = 5" \
   -c "update public.plans set price_monthly_usd = 19.90 where id = 'plus'" \
   -c "update public.plans set allow_heavy = false where id not in ('heavy', 'caminhoes', 'multi', 'maquinas', 'heavy_plus', 'business_total')" \
  && rm -f /tmp/openai-requests.jsonl && curl -s -X POST -d ok http://localhost:54400/__mode >/dev/null && echo reset
