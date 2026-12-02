-- Migração 37 · Comercial (Painel Araújo Tech): PDF de especificações, relatório automático e orçamento com itens
-- No pedido de sistema personalizado: anexar um PDF com as especificações, guardar o relatório que a IA monta
-- a partir dele e montar o orçamento em itens (descrição + valor), que o cliente vê no link para aprovar.
-- Só acrescenta colunas e libera PDF (até 10 MB) no armazenamento dos pedidos. Não apaga nada.
-- Pode rodar de novo sem problema.

begin;

alter table public.sales_custom_requests add column if not exists spec_path text check (spec_path is null or char_length(spec_path) <= 300);
alter table public.sales_custom_requests add column if not exists spec_name text check (spec_name is null or char_length(spec_name) <= 200);
alter table public.sales_custom_requests add column if not exists spec_size integer;
alter table public.sales_custom_requests add column if not exists ai_report jsonb;
alter table public.sales_custom_requests add column if not exists ai_report_at timestamptz;
alter table public.sales_custom_requests add column if not exists quote_items jsonb;

update storage.buckets
   set file_size_limit = 10485760,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
 where id = 'sales-custom';

commit;

-- REVERTER (só se precisar desfazer):
-- alter table public.sales_custom_requests drop column if exists spec_path, drop column if exists spec_name,
--   drop column if exists spec_size, drop column if exists ai_report, drop column if exists ai_report_at, drop column if exists quote_items;
-- update storage.buckets set file_size_limit = 2097152, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'] where id = 'sales-custom';
