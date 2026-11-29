-- DRAFT ONLY: review against live schema before applying.
-- This implements the control plane, NOT enforcement. Never deploy alone.
begin;
create table if not exists public.lbg_maintenance_state (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.lbg_maintenance_state(id, enabled) values (true, false)
on conflict (id) do nothing;
alter table public.lbg_maintenance_state enable row level security;
revoke all on public.lbg_maintenance_state from public, anon, authenticated;
create or replace function public.lbg_get_maintenance()
returns boolean language sql stable security definer
set search_path = ''
as $$ select coalesce((select enabled from public.lbg_maintenance_state where id = true), false) $$;
revoke all on function public.lbg_get_maintenance() from public, anon, authenticated;
grant execute on function public.lbg_get_maintenance() to anon, authenticated;
create or replace function public.lbg_set_maintenance(p_enabled boolean)
returns boolean language plpgsql security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_owner(auth.uid()) then
    raise exception 'Chỉ Chủ sở hữu được thay đổi chế độ bảo trì' using errcode = '42501';
  end if;
  if p_enabled is null then raise exception 'Trạng thái không hợp lệ'; end if;
  update public.lbg_maintenance_state set enabled = p_enabled, updated_at = now(), updated_by = auth.uid() where id = true;
  if not found then raise exception 'Chưa cấu hình bảo trì'; end if;
  return p_enabled;
end;
$$;
revoke all on function public.lbg_set_maintenance(boolean) from public, anon, authenticated;
grant execute on function public.lbg_set_maintenance(boolean) to authenticated;
-- Candidate helper for future restrictive RLS policies and RPC checks.
create or replace function public.lbg_maintenance_allows_access()
returns boolean language sql stable security definer
set search_path = ''
as $$ select not public.lbg_get_maintenance() or coalesce(public.is_owner(auth.uid()), false) $$;
revoke all on function public.lbg_maintenance_allows_access() from public, anon, authenticated;
grant execute on function public.lbg_maintenance_allows_access() to anon, authenticated;
commit;
