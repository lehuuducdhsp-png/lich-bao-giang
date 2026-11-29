-- DRAFT FOR STAGING REVIEW ONLY. Do not run on production or in isolation.
-- Requires maintenance-control-plane.draft.sql reviewed/applied first.
-- PostgREST gate complements restrictive RLS; neither alone covers all products.
begin;
-- Do not overwrite an unrelated pre-request hook.
do $$
begin
 if exists (select 1 from pg_roles r, unnest(coalesce(r.rolconfig, array[]::text[])) cfg
   where r.rolname='authenticator' and cfg like 'pgrst.db_pre_request=%'
   and cfg <> 'pgrst.db_pre_request=public.lbg_maintenance_pre_request') then
   raise exception 'Existing PostgREST hook: review and compose before installation';
 end if;
 if exists (select 1 from pg_db_role_setting s, unnest(s.setconfig) cfg
   where s.setrole=(select oid from pg_roles where rolname='authenticator')
   and cfg like 'pgrst.db_pre_request=%'
   and cfg <> 'pgrst.db_pre_request=public.lbg_maintenance_pre_request') then
   raise exception 'Existing per-database PostgREST hook: review before installation';
 end if;
end $$;

-- Minimal bootstrap status: exposes only state and whether caller is the active owner.
create or replace function public.lbg_maintenance_status()
returns jsonb language sql stable security invoker set search_path = ''
as $$
 select jsonb_build_object('enabled',public.lbg_get_maintenance(),
 'is_owner', coalesce(public.is_owner(auth.uid()),false))
$$;
revoke all on function public.lbg_maintenance_status() from public, anon, authenticated;
grant execute on function public.lbg_maintenance_status() to anon, authenticated;

-- Candidate request guard. Existing authorization still applies after this guard.
-- Allow status reads so clients can display and dismiss the maintenance screen.
-- Allow public branding reads only (no mutation).
create or replace function public.lbg_maintenance_pre_request()
returns void language plpgsql security invoker set search_path = ''
as $$
declare
  v_path text := ltrim(coalesce(current_setting('request.path',true),''),'/');
  v_method text := coalesce(current_setting('request.method',true),'');
begin
  if current_user not in ('anon','authenticated') then return; end if;
  if public.lbg_maintenance_allows_access() then return; end if;
  if v_path in ('rpc/lbg_get_maintenance','rpc/lbg_maintenance_status')
     and v_method in ('GET','HEAD','POST') then return; end if;
  if v_path='site_branding' and v_method in ('GET','HEAD') then return; end if;
  raise sqlstate 'PGRST' using
    message = '{"code":"LBG_MAINTENANCE","message":"Website đang bảo trì","details":null,"hint":null}',
    detail = '{"status":503,"headers":{"Retry-After":"30"}}';
end;
$$;
revoke all on function public.lbg_maintenance_pre_request() from public, anon, authenticated;
grant execute on function public.lbg_maintenance_pre_request() to anon, authenticated;
-- Staging verification required: actual path, method, role and hook reload.
alter role authenticator set pgrst.db_pre_request = 'public.lbg_maintenance_pre_request';

-- Add only restrictive policies; existing permissive policies and grants remain unchanged.
-- Explicit inventory from 29 Nov read-only schema inspection. Abort on drift.
do $$
declare t text;
begin
 foreach t in array array[
 'checkin_pilot_users','checkin_system_settings','profiles',
 'teacher_group_managers','teacher_group_memberships','teacher_group_scoped_access',
 'teacher_group_transfer_log','teacher_groups','teaching_checkin_quota_grants',
 'teaching_checkin_quota_requests','teaching_checkin_slots','teaching_checkins',
 'teaching_schedule_ack_events','teaching_schedule_acknowledgements',
 'teaching_schedule_expectations','tkb_files','user_notifications','user_preferences']
 loop
   if not exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
       where n.nspname='public' and c.relname=t and c.relrowsecurity) then
     raise exception 'Missing RLS-enabled table: %',t;
   end if;
   execute format('create policy lbg_maintenance_guard on public.%I as restrictive for all to anon, authenticated using ((select public.lbg_maintenance_allows_access())) with check ((select public.lbg_maintenance_allows_access()))',t);
 end loop;
end $$;
create policy lbg_maintenance_tkb_guard on storage.objects as restrictive
 for all to anon, authenticated
 using (bucket_id <> 'tkb-private' or (select public.lbg_maintenance_allows_access()))
 with check (bucket_id <> 'tkb-private' or (select public.lbg_maintenance_allows_access()));
notify pgrst, 'reload config';
commit;
-- NOT COMPLETE: verify actual REST and Storage calls using real staging JWTs.
-- Check GraphQL/Realtime and all privileged RPCs outside PostgREST; block any
-- bypass before production. Edge Functions admin-users and google-sheets-owner
-- already explicitly validate active owner; test again on staging.
-- Public static files, public branding and previously downloaded data cannot be recalled.
-- Rollback: first disable maintenance via owner or SQL admin. Reset only the
-- hook installed here; remove only lbg_maintenance_guard/lbg_maintenance_tkb_guard
-- policies after confirming originals are unchanged; reload config.
