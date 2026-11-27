-- =====================================================================
-- TORQ AI — Etapa 4: fotos, gravações de voz e relatórios
-- Execute no Supabase: SQL Editor > New query > cole este arquivo > Run
-- =====================================================================

-- ---------- Planos: recursos de mídia e relatórios ----------
alter table public.plans
  add column if not exists allow_media boolean not null default false,
  add column if not exists allow_reports boolean not null default false;

update public.plans set allow_media = false, allow_reports = false where id = 'free';
update public.plans set allow_media = true,  allow_reports = true  where id in ('driver', 'workshop');

-- ---------- Uso: novos tipos (só assistant_reply conta como consulta) ----------
alter table public.usage_events drop constraint if exists usage_events_kind_check;
alter table public.usage_events
  add constraint usage_events_kind_check check (kind in ('assistant_reply', 'transcription', 'report'));

-- ---------- Anexos (fotos e gravações) ----------
create type public.attachment_kind as enum ('image', 'audio');

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  conversation_id uuid references public.conversations (id) on delete set null,
  message_id uuid references public.messages (id) on delete set null,
  kind public.attachment_kind not null,
  storage_path text not null unique,
  mime_type text not null,
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 10485760),
  width integer,
  height integer,
  duration_ms integer check (duration_ms is null or duration_ms <= 180000),
  transcript text check (transcript is null or char_length(transcript) <= 8000),
  uploaded boolean not null default false,
  created_at timestamptz not null default now(),
  -- Prazo de guarda: 12 meses
  expires_at timestamptz not null default (now() + interval '12 months'),
  -- O caminho sempre começa pela pasta do dono
  constraint attachments_path_owner check (split_part(storage_path, '/', 1) = user_id::text)
);

create index attachments_user_idx on public.attachments (user_id, created_at desc);
create index attachments_message_idx on public.attachments (message_id);
create index attachments_conversation_idx on public.attachments (conversation_id);
create index attachments_expires_idx on public.attachments (expires_at);

alter table public.attachments enable row level security;

create policy "attachments_select_own" on public.attachments for select to authenticated
  using (user_id = (select auth.uid()));
create policy "attachments_insert_own" on public.attachments for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "attachments_update_own" on public.attachments for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "attachments_delete_own" on public.attachments for delete to authenticated
  using (user_id = (select auth.uid()));

-- Só é possível vincular anexos a conversas e mensagens do próprio usuário.
create or replace function public.check_attachment_links()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.conversation_id is not null and not exists (
    select 1 from public.conversations c where c.id = new.conversation_id and c.user_id = new.user_id
  ) then
    raise exception 'conversation_not_owned' using errcode = 'P0001';
  end if;
  if new.message_id is not null and not exists (
    select 1 from public.messages m where m.id = new.message_id and m.user_id = new.user_id
  ) then
    raise exception 'message_not_owned' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger attachments_links_check before insert or update of conversation_id, message_id on public.attachments
  for each row execute function public.check_attachment_links();

-- ---------- Relatórios gerados ----------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  vehicle_id uuid references public.vehicles (id) on delete set null,
  number text not null,
  language text not null check (language in ('pt', 'es')),
  created_at timestamptz not null default now()
);

create index reports_user_idx on public.reports (user_id, created_at desc);
create index reports_vehicle_idx on public.reports (vehicle_id, created_at desc);

alter table public.reports enable row level security;
create policy "reports_select_own" on public.reports for select to authenticated using (user_id = (select auth.uid()));
create policy "reports_insert_own" on public.reports for insert to authenticated with check (user_id = (select auth.uid()));
create policy "reports_delete_own" on public.reports for delete to authenticated using (user_id = (select auth.uid()));

-- =====================================================================
-- Armazenamento privado (Supabase Storage)
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'attachments',
  'attachments',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/x-m4a', 'audio/aac']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Envio: só na própria pasta e só para um anexo registrado e ainda não enviado.
create policy "attachments_storage_insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.attachments a
      where a.storage_path = name and a.user_id = (select auth.uid()) and a.uploaded = false
    )
  );

-- Leitura: só os próprios arquivos e dentro do prazo de guarda.
create policy "attachments_storage_select" on storage.objects for select to authenticated
  using (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.attachments a
      where a.storage_path = name and a.user_id = (select auth.uid()) and a.expires_at > now()
    )
  );

-- Exclusão: o usuário pode apagar os próprios arquivos a qualquer momento.
create policy "attachments_storage_delete" on storage.objects for delete to authenticated
  using (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
