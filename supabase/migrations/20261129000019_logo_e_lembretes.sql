-- Migração 19: logo da oficina no PDF e controle dos e-mails de cobrança.
-- Não altera assinaturas, pagamentos, preços nem o histórico (só colunas novas, vazias).
begin;

-- Logo da oficina (imagem pequena PNG/JPEG, até ~300 KB), em tabela própria para não pesar
-- nas telas que leem o cadastro da oficina. Equipe lê (PDF); só o dono envia ou remove.
create table if not exists public.workshop_logos (
  workshop_id uuid primary key references public.workshops (id) on delete cascade,
  data text not null check (length(data) <= 420000 and data ~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+$'),
  updated_at timestamptz not null default now()
);
alter table public.workshop_logos enable row level security;
drop policy if exists "workshop_logos_read" on public.workshop_logos;
create policy "workshop_logos_read" on public.workshop_logos for select to authenticated
  using (exists (select 1 from public.workshop_members m where m.workshop_id = workshop_logos.workshop_id and m.user_id = (select auth.uid())));
drop policy if exists "workshop_logos_owner_write" on public.workshop_logos;
create policy "workshop_logos_owner_write" on public.workshop_logos for all to authenticated
  using (public.is_workshop_owner(workshop_id))
  with check (public.is_workshop_owner(workshop_id));
grant select, insert, update, delete on public.workshop_logos to authenticated;

-- E-mails ao cliente: lembrete de renovação e confirmação de pagamento (enviados uma única vez)
alter table public.payments
  add column if not exists reminder_sent_at timestamptz,
  add column if not exists confirmation_sent_at timestamptz;

commit;
