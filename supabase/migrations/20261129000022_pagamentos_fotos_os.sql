-- Migração 22: pagamentos da OS (controle do que falta receber) e fotos da OS (aparecem no link do orçamento).
-- Só cria tabelas, funções e uma pasta de arquivos novas, e atualiza a função pública do orçamento para incluir as fotos.
-- Não altera dados existentes, assinaturas, cobranças nem planos. Reverter: bloco "REVERTER" no fim do arquivo.
begin;

-- ---------------------------------------------------------------------
-- 1. Pagamentos recebidos em cada OS (pode ser em partes)
-- ---------------------------------------------------------------------
create table if not exists public.service_order_payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.service_orders (id) on delete cascade,
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0 and amount <= 1e12),
  method text not null default 'cash' check (method in ('cash', 'transfer', 'card', 'other')),
  paid_on date not null default current_date,
  note text check (note is null or char_length(note) <= 200),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists service_order_payments_order_idx on public.service_order_payments (order_id);
create index if not exists service_order_payments_workshop_idx on public.service_order_payments (workshop_id, paid_on desc);

alter table public.service_order_payments enable row level security;
drop policy if exists "service_order_payments_read" on public.service_order_payments;
create policy "service_order_payments_read" on public.service_order_payments for select to authenticated using (public.is_workshop_member(workshop_id));
drop policy if exists "service_order_payments_insert" on public.service_order_payments;
create policy "service_order_payments_insert" on public.service_order_payments for insert to authenticated with check (public.can_write_workshop(workshop_id));
-- Apagar um pagamento lançado: só o responsável (evita sumir com valores recebidos)
drop policy if exists "service_order_payments_delete" on public.service_order_payments;
create policy "service_order_payments_delete" on public.service_order_payments for delete to authenticated
  using (public.can_write_workshop(workshop_id) and public.is_workshop_owner(workshop_id));
grant select, insert, delete on public.service_order_payments to authenticated;

-- ---------------------------------------------------------------------
-- 2. Fotos da OS (arquivo na pasta privada "order-photos"; até 8 por OS)
-- ---------------------------------------------------------------------
create table if not exists public.service_order_photos (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.service_orders (id) on delete cascade,
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  storage_path text not null unique check (char_length(storage_path) <= 200),
  show_client boolean not null default true,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists service_order_photos_order_idx on public.service_order_photos (order_id, created_at);

alter table public.service_order_photos enable row level security;
drop policy if exists "service_order_photos_read" on public.service_order_photos;
create policy "service_order_photos_read" on public.service_order_photos for select to authenticated using (public.is_workshop_member(workshop_id));
drop policy if exists "service_order_photos_insert" on public.service_order_photos;
create policy "service_order_photos_insert" on public.service_order_photos for insert to authenticated with check (public.can_write_workshop(workshop_id));
drop policy if exists "service_order_photos_update" on public.service_order_photos;
create policy "service_order_photos_update" on public.service_order_photos for update to authenticated using (public.can_write_workshop(workshop_id)) with check (public.can_write_workshop(workshop_id));
drop policy if exists "service_order_photos_delete" on public.service_order_photos;
create policy "service_order_photos_delete" on public.service_order_photos for delete to authenticated using (public.can_write_workshop(workshop_id));
grant select, insert, update, delete on public.service_order_photos to authenticated;

-- Coerência: pagamento e foto precisam ser de uma OS da mesma oficina; OS cancelada não recebe pagamento; no máximo 8 fotos
create or replace function public.check_order_extras()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.service_orders o where o.id = new.order_id and o.workshop_id = new.workshop_id) then
    raise exception 'invalid_link' using errcode = 'P0001';
  end if;
  if tg_table_name = 'service_order_payments' and exists (select 1 from public.service_orders o where o.id = new.order_id and o.status = 'canceled') then
    raise exception 'order_closed' using errcode = 'P0001';
  end if;
  if tg_table_name = 'service_order_photos' and tg_op = 'INSERT' then
    if new.storage_path not like new.workshop_id::text || '/' || new.order_id::text || '/%' then
      raise exception 'invalid_link' using errcode = 'P0001';
    end if;
    if (select count(*) from public.service_order_photos p where p.order_id = new.order_id) >= 8 then
      raise exception 'photo_limit' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists service_order_payments_links on public.service_order_payments;
create trigger service_order_payments_links before insert on public.service_order_payments for each row execute function public.check_order_extras();
drop trigger if exists service_order_photos_links on public.service_order_photos;
create trigger service_order_photos_links before insert or update on public.service_order_photos for each row execute function public.check_order_extras();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('order-photos', 'order-photos', false, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Arquivos: pasta "<oficina>/<os>/..."; a equipe vê, quem pode escrever envia e apaga
create or replace function public.order_photo_access(p_name text, p_write boolean)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare ws uuid;
begin
  ws := ((storage.foldername(p_name))[1])::uuid;
  return case when p_write then public.can_write_workshop(ws) else public.is_workshop_member(ws) end;
exception when others then
  return false;
end;
$$;
grant execute on function public.order_photo_access(text, boolean) to authenticated;

drop policy if exists "order_photos_select" on storage.objects;
create policy "order_photos_select" on storage.objects for select to authenticated
  using (bucket_id = 'order-photos' and public.order_photo_access(name, false));
drop policy if exists "order_photos_insert" on storage.objects;
create policy "order_photos_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'order-photos' and public.order_photo_access(name, true));
drop policy if exists "order_photos_delete" on storage.objects;
create policy "order_photos_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'order-photos' and public.order_photo_access(name, true));

-- ---------------------------------------------------------------------
-- 3. Contas a receber: OS prontas ou entregues com saldo em aberto (respeita a segurança de leitura)
-- ---------------------------------------------------------------------
create or replace function public.workshop_receivables(p_workshop uuid)
returns table (order_id uuid, number integer, status public.order_status, total numeric, paid numeric, balance numeric, closed_at timestamptz, opened_at timestamptz,
               client_name text, client_phone text, make text, model text, year integer, plate text)
language sql
stable
security invoker
set search_path = ''
as $$
  select o.id, o.number, o.status, o.total, coalesce(p.paid, 0), o.total - coalesce(p.paid, 0), o.closed_at, o.opened_at,
         c.name, c.phone, v.make, v.model, v.year, v.plate
  from public.service_orders o
  join public.clients c on c.id = o.client_id
  join public.shop_vehicles v on v.id = o.vehicle_id
  left join (select order_id, sum(amount) as paid from public.service_order_payments group by order_id) p on p.order_id = o.id
  where o.workshop_id = p_workshop and o.status in ('ready', 'delivered') and o.total - coalesce(p.paid, 0) > 0
  order by coalesce(o.closed_at, o.opened_at)
  limit 200;
$$;
grant execute on function public.workshop_receivables(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Orçamento público: inclui as fotos marcadas para o cliente (só o caminho; o arquivo sai por link temporário)
-- ---------------------------------------------------------------------
create or replace function public.public_quote(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'number', o.number,
    'order_status', o.status,
    'status', o.quote_status,
    'responded_at', o.quote_responded_at,
    'response_name', o.quote_response_name,
    'response_total', o.quote_response_total,
    'total', o.total,
    'complaint', o.complaint,
    'diagnosis', o.diagnosis,
    'opened_at', o.opened_at,
    'client', split_part(c.name, ' ', 1),
    'vehicle', jsonb_build_object('make', v.make, 'model', v.model, 'year', v.year, 'plate', v.plate),
    'workshop', jsonb_build_object('name', w.name, 'phone', w.phone, 'city', w.city, 'country', w.country, 'currency', w.currency,
                                   'logo', (select l.data from public.workshop_logos l where l.workshop_id = w.id)),
    'items', coalesce((select jsonb_agg(jsonb_build_object('kind', i.kind, 'description', i.description, 'quantity', i.quantity, 'unit_price', i.unit_price) order by i.created_at)
                       from public.service_order_items i where i.order_id = o.id), '[]'::jsonb),
    'photos', coalesce((select jsonb_agg(ph.storage_path order by ph.created_at)
                        from public.service_order_photos ph where ph.order_id = o.id and ph.show_client), '[]'::jsonb)
  )
  from public.service_orders o
  join public.clients c on c.id = o.client_id
  join public.shop_vehicles v on v.id = o.vehicle_id
  join public.workshops w on w.id = o.workshop_id
  where o.quote_token = p_token and o.quote_status is not null;
$$;

commit;

-- REVERTER (só se precisar desfazer; apaga pagamentos e fotos lançados depois desta migração):
-- begin;
-- drop function if exists public.workshop_receivables(uuid);
-- drop policy if exists "order_photos_select" on storage.objects;
-- drop policy if exists "order_photos_insert" on storage.objects;
-- drop policy if exists "order_photos_delete" on storage.objects;
-- drop table if exists public.service_order_photos;
-- drop table if exists public.service_order_payments;
-- drop function if exists public.check_order_extras();
-- drop function if exists public.order_photo_access(text, boolean);
-- (a função public_quote volta à versão da migração 21 rodando de novo o bloco dela)
-- commit;
