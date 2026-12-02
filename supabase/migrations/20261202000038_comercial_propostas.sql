-- Migração 38 · Comercial (Painel Araújo Tech): módulo de Propostas Inteligentes
-- Evolui os pedidos de sistema personalizado para propostas completas:
--   * número da proposta, nome do projeto, cliente cadastrado, status comerciais completos;
--   * condições (desconto, pagamento, validade, inclui / não inclui, serviços adicionais, moeda);
--   * custos internos e margem (nunca vão para o link do cliente);
--   * versões congeladas (o que foi enviado ao cliente não muda mais), histórico de eventos e visualizações;
--   * vários arquivos por pedido (PDF, Word, texto) para a IA ler;
--   * parâmetros padrão de preço da empresa (custo da hora, margem, moeda).
-- Não apaga nada. Pode rodar de novo sem problema.

begin;

-- 1) Status comerciais novos (os antigos são convertidos)
alter table public.sales_custom_requests drop constraint if exists sales_custom_requests_status_check;
update public.sales_custom_requests set status = case status
  when 'new' then 'draft' when 'analyzing' then 'review' when 'quoted' then 'sent' when 'won' then 'approved' when 'lost' then 'rejected' else status end
 where status in ('new', 'analyzing', 'quoted', 'won', 'lost');
alter table public.sales_custom_requests alter column status set default 'draft';
alter table public.sales_custom_requests add constraint sales_custom_requests_status_check
  check (status in ('draft', 'review', 'sent', 'viewed', 'negotiating', 'changes', 'approved', 'rejected', 'expired', 'converted'));

alter table public.sales_custom_requests drop constraint if exists sales_custom_requests_client_decision_check;
alter table public.sales_custom_requests add constraint sales_custom_requests_client_decision_check
  check (client_decision is null or client_decision in ('approved', 'rejected', 'changes'));

-- 2) Número da proposta
create sequence if not exists public.sales_proposal_no_seq;
alter table public.sales_custom_requests add column if not exists proposal_no bigint;
update public.sales_custom_requests r set proposal_no = s.n
  from (select id, nextval('public.sales_proposal_no_seq') as n from public.sales_custom_requests where proposal_no is null order by created_at) s
 where r.id = s.id;
alter table public.sales_custom_requests alter column proposal_no set default nextval('public.sales_proposal_no_seq');
create unique index if not exists sales_custom_requests_no_idx on public.sales_custom_requests (proposal_no);
grant usage on sequence public.sales_proposal_no_seq to authenticated;

-- 3) Dados da proposta
alter table public.sales_custom_requests add column if not exists project_name text check (project_name is null or char_length(project_name) <= 160);
alter table public.sales_custom_requests add column if not exists client_id uuid references public.sales_clients (id) on delete set null;
alter table public.sales_custom_requests add column if not exists intro text check (intro is null or char_length(intro) <= 4000);
alter table public.sales_custom_requests add column if not exists tech_spec text check (tech_spec is null or char_length(tech_spec) <= 12000);
alter table public.sales_custom_requests add column if not exists technologies text check (technologies is null or char_length(technologies) <= 1000);
alter table public.sales_custom_requests add column if not exists modules jsonb;
alter table public.sales_custom_requests add column if not exists extras jsonb;
alter table public.sales_custom_requests add column if not exists discount_type text check (discount_type is null or discount_type in ('pct', 'amount'));
alter table public.sales_custom_requests add column if not exists discount_value numeric(14, 2) check (discount_value is null or discount_value >= 0);
alter table public.sales_custom_requests add column if not exists payment_terms text check (payment_terms is null or char_length(payment_terms) <= 2000);
alter table public.sales_custom_requests add column if not exists valid_days integer check (valid_days is null or valid_days between 1 and 180);
alter table public.sales_custom_requests add column if not exists includes text check (includes is null or char_length(includes) <= 3000);
alter table public.sales_custom_requests add column if not exists excludes text check (excludes is null or char_length(excludes) <= 3000);
alter table public.sales_custom_requests add column if not exists currency text not null default 'PYG' check (currency in ('PYG', 'USD', 'BRL'));
-- Custos internos (só a equipe vê)
alter table public.sales_custom_requests add column if not exists cost_hour numeric(14, 2) check (cost_hour is null or cost_hour >= 0);
alter table public.sales_custom_requests add column if not exists margin_pct numeric(5, 2) check (margin_pct is null or (margin_pct >= 0 and margin_pct < 95));
alter table public.sales_custom_requests add column if not exists other_costs numeric(14, 2) check (other_costs is null or other_costs >= 0);
alter table public.sales_custom_requests add column if not exists scenario text check (scenario is null or scenario in ('min', 'rec', 'max'));
-- Acompanhamento
alter table public.sales_custom_requests add column if not exists current_version integer not null default 0;
alter table public.sales_custom_requests add column if not exists sent_at timestamptz;
alter table public.sales_custom_requests add column if not exists views_count integer not null default 0;
alter table public.sales_custom_requests add column if not exists first_viewed_at timestamptz;
alter table public.sales_custom_requests add column if not exists last_viewed_at timestamptz;
alter table public.sales_custom_requests add column if not exists original_amount numeric(14, 2);
alter table public.sales_custom_requests add column if not exists final_amount numeric(14, 2);
alter table public.sales_custom_requests add column if not exists accepted_version integer;
alter table public.sales_custom_requests add column if not exists client_doc text check (client_doc is null or char_length(client_doc) <= 40);
alter table public.sales_custom_requests add column if not exists client_role text check (client_role is null or char_length(client_role) <= 80);
alter table public.sales_custom_requests add column if not exists client_email text check (client_email is null or char_length(client_email) <= 160);
alter table public.sales_custom_requests add column if not exists converted_at timestamptz;

-- 4) Arquivos do pedido (PDF, Word, texto) que a IA lê
create table if not exists public.sales_custom_request_files (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.sales_custom_requests (id) on delete cascade,
  storage_path text not null unique check (char_length(storage_path) <= 300),
  name text check (name is null or char_length(name) <= 200),
  size integer,
  mime text check (mime is null or char_length(mime) <= 120),
  created_at timestamptz not null default now()
);
create index if not exists sales_custom_request_files_req_idx on public.sales_custom_request_files (request_id, created_at);
insert into public.sales_custom_request_files (request_id, storage_path, name, size, mime)
select id, spec_path, spec_name, spec_size, 'application/pdf' from public.sales_custom_requests where spec_path is not null
on conflict (storage_path) do nothing;

-- 5) Versões enviadas ao cliente (congeladas)
create table if not exists public.sales_proposal_versions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.sales_custom_requests (id) on delete cascade,
  version integer not null check (version >= 1),
  snapshot jsonb not null,
  total numeric(14, 2) not null default 0,
  share_hash text unique,
  expires_at timestamptz,
  sent_by text check (sent_by is null or char_length(sent_by) <= 120),
  views_count integer not null default 0,
  first_viewed_at timestamptz,
  last_viewed_at timestamptz,
  decision text check (decision is null or decision in ('approved', 'rejected', 'changes')),
  decided_at timestamptz,
  decided_name text check (decided_name is null or char_length(decided_name) <= 120),
  decided_doc text check (decided_doc is null or char_length(decided_doc) <= 40),
  decided_role text check (decided_role is null or char_length(decided_role) <= 80),
  decided_email text check (decided_email is null or char_length(decided_email) <= 160),
  decided_comment text check (decided_comment is null or char_length(decided_comment) <= 2000),
  decided_ip_hash text check (decided_ip_hash is null or char_length(decided_ip_hash) <= 80),
  decided_agent text check (decided_agent is null or char_length(decided_agent) <= 300),
  created_at timestamptz not null default now(),
  unique (request_id, version)
);

-- O conteúdo enviado nunca muda (nem pela chave do servidor)
create or replace function public.sales_proposal_versions_frozen() returns trigger language plpgsql as $$
begin
  if new.snapshot is distinct from old.snapshot or new.total is distinct from old.total
     or new.version is distinct from old.version or new.request_id is distinct from old.request_id then
    raise exception 'Versão enviada não pode ser alterada';
  end if;
  if old.decision is not null and (new.decision is distinct from old.decision or new.decided_at is distinct from old.decided_at) then
    raise exception 'Resposta do cliente não pode ser alterada';
  end if;
  return new;
end $$;
drop trigger if exists sales_proposal_versions_frozen on public.sales_proposal_versions;
create trigger sales_proposal_versions_frozen before update on public.sales_proposal_versions
  for each row execute function public.sales_proposal_versions_frozen();

-- Links que já existiam viram a versão 1 (continuam funcionando)
insert into public.sales_proposal_versions (request_id, version, snapshot, total, share_hash, expires_at, decision, decided_at, decided_name, decided_comment, created_at)
select r.id, 1,
       jsonb_build_object('no', r.proposal_no, 'version', 1, 'business_name', r.business_name, 'contact_name', r.contact_name,
         'description', r.description, 'items', coalesce(r.quote_items, '[]'::jsonb), 'extras', '[]'::jsonb,
         'subtotal', coalesce(r.quote_amount, 0), 'total', coalesce(r.quote_amount, 0), 'monthly_total', 0,
         'days', r.quote_days, 'notes', r.quote_notes, 'currency', 'PYG', 'valid_until', r.share_expires_at, 'created_at', coalesce(r.updated_at, r.created_at)),
       coalesce(r.quote_amount, 0), r.share_hash, r.share_expires_at, r.client_decision, r.client_decided_at, r.client_name, r.client_comment,
       coalesce(r.updated_at, r.created_at)
  from public.sales_custom_requests r
 where r.share_hash is not null
   and not exists (select 1 from public.sales_proposal_versions v where v.request_id = r.id);
update public.sales_custom_requests r set current_version = 1, sent_at = coalesce(r.sent_at, r.updated_at), original_amount = coalesce(r.original_amount, r.quote_amount)
 where r.current_version = 0 and exists (select 1 from public.sales_proposal_versions v where v.request_id = r.id);

-- 6) Histórico (eventos da proposta)
create table if not exists public.sales_proposal_events (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.sales_custom_requests (id) on delete cascade,
  version integer,
  kind text not null check (char_length(kind) <= 40),
  detail text check (detail is null or char_length(detail) <= 2000),
  actor text check (actor is null or char_length(actor) <= 120),
  created_at timestamptz not null default now()
);
create index if not exists sales_proposal_events_req_idx on public.sales_proposal_events (request_id, created_at);

-- 7) Segurança: só a equipe do Painel (o cliente e o vendedor passam pelo servidor)
alter table public.sales_custom_request_files enable row level security;
alter table public.sales_proposal_versions enable row level security;
alter table public.sales_proposal_events enable row level security;
drop policy if exists "sales_custom_request_files_team" on public.sales_custom_request_files;
create policy "sales_custom_request_files_team" on public.sales_custom_request_files for all to authenticated
  using (public.is_sales_staff()) with check (public.is_sales_staff());
drop policy if exists "sales_proposal_versions_read" on public.sales_proposal_versions;
create policy "sales_proposal_versions_read" on public.sales_proposal_versions for select to authenticated using (public.is_sales_staff());
drop policy if exists "sales_proposal_versions_insert" on public.sales_proposal_versions;
create policy "sales_proposal_versions_insert" on public.sales_proposal_versions for insert to authenticated with check (public.is_sales_staff());
drop policy if exists "sales_proposal_versions_update" on public.sales_proposal_versions;
create policy "sales_proposal_versions_update" on public.sales_proposal_versions for update to authenticated using (public.is_sales_staff()) with check (public.is_sales_staff());
drop policy if exists "sales_proposal_events_read" on public.sales_proposal_events;
create policy "sales_proposal_events_read" on public.sales_proposal_events for select to authenticated using (public.is_sales_staff());
drop policy if exists "sales_proposal_events_insert" on public.sales_proposal_events;
create policy "sales_proposal_events_insert" on public.sales_proposal_events for insert to authenticated with check (public.is_sales_staff());
grant select, insert, update, delete on public.sales_custom_request_files to authenticated;
grant select, insert, update on public.sales_proposal_versions to authenticated;
grant select, insert on public.sales_proposal_events to authenticated;

-- 8) Parâmetros de preço da empresa
alter table public.sales_config add column if not exists proposal_cost_hour numeric(14, 2) not null default 60000;
alter table public.sales_config add column if not exists proposal_margin_pct numeric(5, 2) not null default 40;
alter table public.sales_config add column if not exists proposal_currency text not null default 'PYG' check (proposal_currency in ('PYG', 'USD', 'BRL'));
alter table public.sales_config add column if not exists proposal_valid_days integer not null default 15 check (proposal_valid_days between 1 and 180);
alter table public.sales_config add column if not exists proposal_payment_terms text check (proposal_payment_terms is null or char_length(proposal_payment_terms) <= 2000);

-- 9) Armazenamento: PDF, Word, texto e imagens (até 10 MB)
update storage.buckets
   set file_size_limit = 10485760,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf',
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain']
 where id = 'sales-custom';

commit;

-- REVERTER (só se precisar desfazer; perde versões e histórico):
-- drop table if exists public.sales_proposal_events, public.sales_proposal_versions, public.sales_custom_request_files;
-- drop function if exists public.sales_proposal_versions_frozen();
