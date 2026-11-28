-- =====================================================================
-- TORQ AI — correções de segurança (bloco 1), 28/11/2026
--
-- O que este arquivo faz (nada aqui apaga dados):
--   1. B11: conta sem plano ativo não grava conversas, mensagens nem registros
--      de uso diretamente pela API. Mensagens "do assistente" só podem ser
--      gravadas durante uma consulta reservada (usage_begin).
--   2. B5: depois de rebaixar o plano, os funcionários acima do limite do novo
--      plano passam a ter acesso só de leitura (ninguém é removido).
--   3. M9 (base): excluir clientes, veículos, ordens de serviço e agendamentos
--      passa a ser permitido somente ao responsável (dono) da oficina.
--   4. B6: entrar numa equipe passa a exigir aceite. O dono envia um convite
--      e a pessoa aceita ou recusa dentro do TORQ AI.
--
-- Pode ser executado mais de uma vez sem efeito colateral.
-- Tudo roda numa transação só: se qualquer comando falhar, nada é alterado.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Plano ativo (usado pelas regras abaixo)
-- ---------------------------------------------------------------------
create or replace function public.has_active_plan(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles pr join public.plans pl on pl.id = pr.plan_id
    where pr.id = p_user and pr.plan_id <> 'free' and not pr.suspended
  );
$$;
revoke execute on function public.has_active_plan(uuid) from public, anon;
grant execute on function public.has_active_plan(uuid) to authenticated;

-- Conversas: só com plano ativo
drop policy if exists "conversations_insert_own" on public.conversations;
create policy "conversations_insert_own" on public.conversations for insert to authenticated
  with check (user_id = (select auth.uid()) and public.has_active_plan((select auth.uid())));

-- Mensagens: só com plano ativo, em conversa própria. Mensagem do assistente só
-- enquanto houver uma consulta reservada e ainda não concluída (o servidor grava
-- a resposta da IA dentro desse intervalo; a API pública não consegue forjá-la).
drop policy if exists "messages_insert_own" on public.messages;
create policy "messages_insert_own" on public.messages for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.has_active_plan((select auth.uid()))
    and exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = (select auth.uid()))
    and (
      role = 'user'
      or exists (
        select 1 from public.usage_events ue
        where ue.user_id = (select auth.uid()) and ue.kind = 'assistant_reply' and ue.pending
          and ue.created_at > now() - interval '15 minutes'
      )
    )
  );

-- Registros de uso: a API só grava transcrições e relatórios, e só com plano ativo.
-- Consultas e fichas são registradas exclusivamente por usage_begin/usage_finish.
drop policy if exists "usage_insert_own" on public.usage_events;
create policy "usage_insert_own" on public.usage_events for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and kind in ('transcription', 'report')
    and not pending
    and public.has_active_plan((select auth.uid()))
  );

-- ---------------------------------------------------------------------
-- 2. B5: funcionários acima do limite do plano ficam só com leitura
-- ---------------------------------------------------------------------
create or replace function public.is_workshop_owner(p_workshop uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.workshops w where w.id = p_workshop and w.owner_id = (select auth.uid()));
$$;
revoke execute on function public.is_workshop_owner(uuid) from public, anon;
grant execute on function public.is_workshop_owner(uuid) to authenticated;

create or replace function public.can_write_workshop(p_workshop uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workshop_members m
    join public.workshops w on w.id = m.workshop_id
    join public.profiles pr on pr.id = w.owner_id
    join public.plans p on p.id = pr.plan_id
    where m.workshop_id = p_workshop
      and m.user_id = (select auth.uid())
      and p.allow_workshop
      and not pr.suspended
      and (
        m.role = 'owner'
        -- Funcionário: só os primeiros (por data de entrada) dentro do limite do plano atual
        or (
          select count(*) from public.workshop_members o
          where o.workshop_id = m.workshop_id and o.role = 'staff'
            and (o.created_at, o.user_id) < (m.created_at, m.user_id)
        ) < greatest(coalesce(p.max_team_members, 1) - 1, 0)
      )
  );
$$;

-- ---------------------------------------------------------------------
-- 3. M9 (base): exclusões somente pelo dono da oficina
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['clients', 'shop_vehicles', 'service_orders', 'appointments'] loop
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.can_write_workshop(workshop_id) and public.is_workshop_owner(workshop_id))',
      t || '_delete', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 4. B6: convites para a equipe (aceite obrigatório)
-- ---------------------------------------------------------------------
create table if not exists public.workshop_invites (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  invited_by uuid references auth.users (id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'canceled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
create unique index if not exists workshop_invites_one_pending on public.workshop_invites (workshop_id, user_id) where status = 'pending';
create index if not exists workshop_invites_user_idx on public.workshop_invites (user_id) where status = 'pending';
create index if not exists workshop_invites_invited_by_idx on public.workshop_invites (invited_by) where invited_by is not null;
alter table public.workshop_invites enable row level security;
-- Sem regras de acesso direto: tudo passa pelas funções abaixo.

-- O dono convida (mesmo nome de antes, para o sistema publicado continuar funcionando):
-- agora cria um convite pendente em vez de colocar a pessoa direto na equipe.
create or replace function public.workshop_add_member(p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ws uuid;
  v_max integer;
  v_count integer;
  v_user uuid;
  v_id uuid;
begin
  select w.id, p.max_team_members into v_ws, v_max
  from public.workshops w join public.profiles pr on pr.id = w.owner_id join public.plans p on p.id = pr.plan_id
  where w.owner_id = auth.uid();
  if v_ws is null then raise exception 'not_owner' using errcode = 'P0001'; end if;
  select (select count(*) from public.workshop_members where workshop_id = v_ws)
       + (select count(*) from public.workshop_invites where workshop_id = v_ws and status = 'pending')
    into v_count;
  if v_count >= v_max then raise exception 'team_limit' using errcode = 'P0001', hint = v_max::text; end if;
  select id into v_user from auth.users where lower(email) = lower(trim(p_email));
  if v_user is null then raise exception 'user_not_found' using errcode = 'P0001'; end if;
  if exists (select 1 from public.workshop_members where user_id = v_user) then raise exception 'already_member' using errcode = 'P0001'; end if;
  if exists (select 1 from public.workshop_invites where workshop_id = v_ws and user_id = v_user and status = 'pending') then
    raise exception 'already_invited' using errcode = 'P0001';
  end if;
  insert into public.workshop_invites (workshop_id, user_id, invited_by) values (v_ws, v_user, auth.uid()) returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.workshop_add_member(text) from public, anon;
grant execute on function public.workshop_add_member(text) to authenticated;

-- Convites pendentes recebidos pelo usuário
create or replace function public.workshop_invites_mine()
returns table (id uuid, workshop_name text, invited_by_name text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, w.name, pr.full_name, i.created_at
  from public.workshop_invites i
  join public.workshops w on w.id = i.workshop_id
  left join public.profiles pr on pr.id = i.invited_by
  where i.user_id = auth.uid() and i.status = 'pending'
  order by i.created_at;
$$;
revoke execute on function public.workshop_invites_mine() from public, anon;
grant execute on function public.workshop_invites_mine() to authenticated;

-- Convites pendentes enviados pela oficina do dono
create or replace function public.workshop_invites_sent()
returns table (id uuid, email text, full_name text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, u.email::text, pr.full_name, i.created_at
  from public.workshop_invites i
  join public.workshops w on w.id = i.workshop_id and w.owner_id = auth.uid()
  join auth.users u on u.id = i.user_id
  left join public.profiles pr on pr.id = i.user_id
  where i.status = 'pending'
  order by i.created_at;
$$;
revoke execute on function public.workshop_invites_sent() from public, anon;
grant execute on function public.workshop_invites_sent() to authenticated;

-- Aceitar ou recusar (somente a pessoa convidada)
create or replace function public.workshop_invite_respond(p_invite uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.workshop_invites%rowtype;
  v_max integer;
begin
  select * into v_inv from public.workshop_invites where id = p_invite and user_id = auth.uid() and status = 'pending' for update;
  if not found then raise exception 'invalid_invite' using errcode = 'P0001'; end if;
  if not p_accept then
    update public.workshop_invites set status = 'declined', responded_at = now() where id = p_invite;
    return;
  end if;
  if exists (select 1 from public.workshop_members where user_id = auth.uid()) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;
  select p.max_team_members into v_max
    from public.workshops w join public.profiles pr on pr.id = w.owner_id join public.plans p on p.id = pr.plan_id
    where w.id = v_inv.workshop_id;
  if (select count(*) from public.workshop_members where workshop_id = v_inv.workshop_id) >= coalesce(v_max, 1) then
    raise exception 'team_limit' using errcode = 'P0001', hint = coalesce(v_max, 1)::text;
  end if;
  insert into public.workshop_members (workshop_id, user_id, role) values (v_inv.workshop_id, auth.uid(), 'staff');
  update public.workshop_invites set status = 'accepted', responded_at = now() where id = p_invite;
  -- Outros convites pendentes da mesma pessoa deixam de valer
  update public.workshop_invites set status = 'canceled', responded_at = now()
    where user_id = auth.uid() and status = 'pending' and id <> p_invite;
end;
$$;
revoke execute on function public.workshop_invite_respond(uuid, boolean) from public, anon;
grant execute on function public.workshop_invite_respond(uuid, boolean) to authenticated;

-- Cancelar um convite enviado (somente o dono)
create or replace function public.workshop_invite_cancel(p_invite uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.workshop_invites i set status = 'canceled', responded_at = now()
  from public.workshops w
  where i.id = p_invite and i.status = 'pending' and w.id = i.workshop_id and w.owner_id = auth.uid();
  if not found then raise exception 'invalid_invite' using errcode = 'P0001'; end if;
end;
$$;
revoke execute on function public.workshop_invite_cancel(uuid) from public, anon;
grant execute on function public.workshop_invite_cancel(uuid) to authenticated;

commit;
