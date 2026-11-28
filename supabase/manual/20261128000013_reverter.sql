-- TORQ AI — DESFAZER a migração 13 (use só se algo der errado)
-- Volta as regras e funções exatamente como estavam na migração 12.
-- Não apaga nenhum dado. A tabela de convites fica no banco, sem uso.
begin;

drop policy if exists "conversations_insert_own" on public.conversations;
create policy "conversations_insert_own" on public.conversations for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "messages_insert_own" on public.messages;
create policy "messages_insert_own" on public.messages for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = (select auth.uid()))
  );

drop policy if exists "usage_insert_own" on public.usage_events;
create policy "usage_insert_own" on public.usage_events for insert to authenticated
  with check (user_id = (select auth.uid()));

create or replace function public.can_write_workshop(p_workshop uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_workshop_member(p_workshop) and exists (
    select 1 from public.workshops w
    join public.profiles pr on pr.id = w.owner_id
    join public.plans p on p.id = pr.plan_id
    where w.id = p_workshop and p.allow_workshop and not pr.suspended
  );
$$;

do $$
declare t text;
begin
  foreach t in array array['clients', 'shop_vehicles', 'service_orders', 'appointments'] loop
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.can_write_workshop(workshop_id))', t || '_delete', t);
  end loop;
end $$;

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
begin
  select w.id, p.max_team_members into v_ws, v_max
  from public.workshops w join public.profiles pr on pr.id = w.owner_id join public.plans p on p.id = pr.plan_id
  where w.owner_id = auth.uid();
  if v_ws is null then raise exception 'not_owner' using errcode = 'P0001'; end if;
  select count(*) into v_count from public.workshop_members where workshop_id = v_ws;
  if v_count >= v_max then raise exception 'team_limit' using errcode = 'P0001', hint = v_max::text; end if;
  select id into v_user from auth.users where lower(email) = lower(trim(p_email));
  if v_user is null then raise exception 'user_not_found' using errcode = 'P0001'; end if;
  if exists (select 1 from public.workshop_members where user_id = v_user) then raise exception 'already_member' using errcode = 'P0001'; end if;
  insert into public.workshop_members (workshop_id, user_id, role) values (v_ws, v_user, 'staff');
  return v_user;
end;
$$;

-- Convites pendentes deixam de valer (o registro continua guardado)
update public.workshop_invites set status = 'canceled', responded_at = now() where status = 'pending';

commit;
