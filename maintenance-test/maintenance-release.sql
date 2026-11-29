-- TEST #115: release migration, default OFF.
-- The private TKB storage policies already require an accessible tkb_files row.
-- Restrict tkb_files, do not change storage ownership or policies.
-- Execute atomically; the ON tests below are uncommitted and reset to OFF.
begin;
set local lock_timeout='3s';
set local statement_timeout='60s';

do $$
begin
 if to_regnamespace('lbg_maintenance_private') is not null then
   raise exception 'Maintenance schema already exists; inspect before applying';
 end if;
 if exists(select 1 from pg_roles r,unnest(coalesce(r.rolconfig,array[]::text[])) cfg
   where r.rolname='authenticator' and cfg like 'pgrst.db_pre_request=%')
 or exists(select 1 from pg_db_role_setting s,unnest(s.setconfig) cfg
   where s.setrole=(select oid from pg_roles where rolname='authenticator')
     and cfg like 'pgrst.db_pre_request=%') then
   raise exception 'Existing PostgREST pre-request hook requires review';
 end if;
 if (select count(*) from public.profiles where public.is_owner(id))<>1 then
   raise exception 'Expected exactly one active owner';
 end if;
 if (select count(*) from pg_policies where schemaname='storage' and tablename='objects'
     and policyname in ('storage_tkb_read','storage_tkb_insert','storage_tkb_delete')
     and (coalesce(qual,'')||coalesce(with_check,'')) like '%tkb_files%')<>3 then
   raise exception 'Storage policy dependencies changed';
 end if;
 if exists(select 1 from pg_policies where schemaname='storage' and tablename='objects'
    and policyname not in ('storage_tkb_read','storage_tkb_insert','storage_tkb_delete',
    'storage_branding_public_read','storage_branding_owner_insert','storage_branding_owner_update','storage_branding_owner_delete')) then
    raise exception 'Unexpected Storage policy; review';
 end if;
end $$;

create schema lbg_maintenance_private;
revoke all on schema lbg_maintenance_private from public,anon,authenticated;
grant usage on schema lbg_maintenance_private to anon,authenticated;
create table lbg_maintenance_private.state (
 id boolean primary key default true check(id),
 enabled boolean not null default false,
 updated_at timestamptz not null default now(),
 updated_by uuid
);
alter table lbg_maintenance_private.state enable row level security;
revoke all on lbg_maintenance_private.state from public,anon,authenticated;
insert into lbg_maintenance_private.state(id,enabled) values(true,false);

create function lbg_maintenance_private.enabled()
returns boolean language sql stable security definer set search_path=''
as $$select coalesce((select enabled from lbg_maintenance_private.state where id),true)$$;
revoke all on function lbg_maintenance_private.enabled() from public,anon,authenticated;
grant execute on function lbg_maintenance_private.enabled() to anon,authenticated;

create function lbg_maintenance_private.set_enabled(p_enabled boolean)
returns boolean language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is null or not coalesce(public.is_owner(auth.uid()),false) then
   raise exception 'Chỉ Chủ sở hữu được thay đổi chế độ bảo trì' using errcode='42501';
 end if;
 if p_enabled is null then raise exception 'Trạng thái không hợp lệ' using errcode='22004';end if;
 update lbg_maintenance_private.state set enabled=p_enabled,updated_at=now(),updated_by=auth.uid() where id=true;
 if not found then raise exception 'Chưa cấu hình bảo trì';end if;
 return p_enabled;
end $$;
revoke all on function lbg_maintenance_private.set_enabled(boolean) from public,anon,authenticated;
grant execute on function lbg_maintenance_private.set_enabled(boolean) to authenticated;

create function public.lbg_maintenance_status()
returns jsonb language sql stable security invoker set search_path=''
as $$select jsonb_build_object('enabled',lbg_maintenance_private.enabled(),'is_owner',coalesce(public.is_owner(auth.uid()),false))$$;
revoke all on function public.lbg_maintenance_status() from public,anon,authenticated;
grant execute on function public.lbg_maintenance_status() to anon,authenticated;

create function public.lbg_set_maintenance(p_enabled boolean)
returns boolean language sql security invoker set search_path=''
as $$select lbg_maintenance_private.set_enabled(p_enabled)$$;
revoke all on function public.lbg_set_maintenance(boolean) from public,anon,authenticated;
grant execute on function public.lbg_set_maintenance(boolean) to authenticated;

create function lbg_maintenance_private.allows_access()
returns boolean language sql stable security invoker set search_path=''
as $$select not lbg_maintenance_private.enabled() or coalesce(public.is_owner(auth.uid()),false)$$;
revoke all on function lbg_maintenance_private.allows_access() from public,anon,authenticated;
grant execute on function lbg_maintenance_private.allows_access() to anon,authenticated;

create function public.lbg_maintenance_pre_request()
returns void language plpgsql security invoker set search_path=''
as $$
declare
 v_path text:=ltrim(coalesce(current_setting('request.path',true),''),'/');
 v_method text:=coalesce(current_setting('request.method',true),'');
begin
 if current_user not in ('anon','authenticated') then return; end if;
 if lbg_maintenance_private.allows_access() then return; end if;
 if v_path='rpc/lbg_maintenance_status' and v_method in ('GET','HEAD','POST') then return; end if;
 if v_path='site_branding' and v_method in ('GET','HEAD') then return; end if;
 raise sqlstate 'PGRST' using message='{"code":"LBG_MAINTENANCE","message":"Website đang bảo trì","details":null,"hint":null}',detail='{"status":503,"headers":{"Retry-After":"30"}}';
end $$;
revoke all on function public.lbg_maintenance_pre_request() from public,anon,authenticated;
grant execute on function public.lbg_maintenance_pre_request() to anon,authenticated;

do $$
declare t text;
begin
 foreach t in array array[
 'checkin_pilot_users','checkin_system_settings','profiles','teacher_group_managers',
 'teacher_group_memberships','teacher_group_scoped_access','teacher_group_transfer_log',
 'teacher_groups','teaching_checkin_quota_grants','teaching_checkin_quota_requests',
 'teaching_checkin_slots','teaching_checkins','teaching_schedule_ack_events',
 'teaching_schedule_acknowledgements','teaching_schedule_expectations','tkb_files',
 'user_notifications','user_preferences']
 loop
   if not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
       where n.nspname='public' and c.relname=t and c.relrowsecurity) then
     raise exception 'Missing RLS-enabled table: %',t;
   end if;
   execute format('create policy lbg_maintenance_guard on public.%I as restrictive for all to anon,authenticated using ((select lbg_maintenance_private.allows_access())) with check ((select lbg_maintenance_private.allows_access()))',t);
 end loop;
end $$;

-- Transactional assertions with existing roles. No actual user's password/session is changed.
do $$
declare own uuid; other_id uuid; r text; expected int; actual int; n bigint;
begin
 select id into strict own from public.profiles where public.is_owner(id);
 -- Verify owner toggle, status, direct RLS and API pre-request while ON.
 perform set_config('request.jwt.claim.sub',own::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',own,'role','authenticated')::text,true);
 execute 'set local role authenticated';
 if public.lbg_maintenance_status() <> '{"enabled":false,"is_owner":true}'::jsonb then raise exception 'Owner OFF status';end if;
 if not public.lbg_set_maintenance(true) then raise exception 'Owner ON toggle';end if;
 if public.lbg_maintenance_status() <> '{"enabled":true,"is_owner":true}'::jsonb then raise exception 'Owner ON status';end if;
 if not exists(select 1 from public.profiles where id=own) then raise exception 'Owner profile blocked';end if;
 perform set_config('request.path','/rpc/my_access_context',true);
 perform set_config('request.method','POST',true);
 perform public.lbg_maintenance_pre_request();
 execute 'reset role';
 -- Use one actual profile per non-owner role (no row edits).
 foreach r in array array['user','uploader'] loop
   select id into other_id from public.profiles where role=r and is_active limit 1;
   if other_id is null then raise exception 'Missing test role %',r;end if;
   perform set_config('request.jwt.claim.sub',other_id::text,true);
   perform set_config('request.jwt.claims',jsonb_build_object('sub',other_id,'role','authenticated')::text,true);
   execute 'set local role authenticated';
   if public.lbg_maintenance_status() <> '{"enabled":true,"is_owner":false}'::jsonb then raise exception 'Nonowner status';end if;
   begin perform public.lbg_set_maintenance(false);raise exception 'Unauthorized toggle succeeded';exception when insufficient_privilege then null;end;
   if exists(select 1 from public.profiles where id=other_id) then raise exception 'Profile bypass';end if;
   if exists(select 1 from public.tkb_files) then raise exception 'TKB metadata bypass';end if;
   if exists(select 1 from storage.objects where bucket_id='tkb-private') then raise exception 'TKB storage bypass';end if;
   perform set_config('request.path','/rpc/my_access_context',true);
   begin perform public.lbg_maintenance_pre_request();raise exception 'RPC bypass';exception when sqlstate 'PGRST' then null;end;
   perform set_config('request.path','/rpc/lbg_maintenance_status',true);
   perform public.lbg_maintenance_pre_request();
   execute 'reset role';
 end loop;
 -- Anonymous status works, other API paths denied.
 perform set_config('request.jwt.claim.sub','',true);
 perform set_config('request.jwt.claims','{"role":"anon"}',true);
 execute 'set local role anon';
 if public.lbg_maintenance_status() <> '{"enabled":true,"is_owner":false}'::jsonb then raise exception 'Anon status';end if;
 if has_function_privilege(current_user,'public.lbg_set_maintenance(boolean)','EXECUTE') then raise exception 'Anon toggle grant';end if;
 perform set_config('request.path','/rpc/lbg_maintenance_status',true);perform public.lbg_maintenance_pre_request();
 perform set_config('request.path','/tkb_files',true);
 begin perform public.lbg_maintenance_pre_request();raise exception 'Anon API bypass';exception when sqlstate 'PGRST' then null;end;
 execute 'reset role';
 -- Turn OFF before transaction commit and verify access restored.
 perform set_config('request.jwt.claim.sub',own::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',own,'role','authenticated')::text,true);
 execute 'set local role authenticated';
 if public.lbg_set_maintenance(false) then raise exception 'Owner OFF toggle';end if;
 execute 'reset role';
 foreach r in array array['user','uploader'] loop
   select id into other_id from public.profiles where role=r and is_active limit 1;
   perform set_config('request.jwt.claim.sub',other_id::text,true);
   perform set_config('request.jwt.claims',jsonb_build_object('sub',other_id,'role','authenticated')::text,true);
   execute 'set local role authenticated';
   if public.lbg_maintenance_status() <> '{"enabled":false,"is_owner":false}'::jsonb then raise exception 'OFF status not restored';end if;
   if not exists(select 1 from public.profiles where id=other_id) then raise exception 'OFF access not restored';end if;
   perform set_config('request.path','/rpc/my_access_context',true);perform public.lbg_maintenance_pre_request();
   execute 'reset role';
 end loop;
 update lbg_maintenance_private.state set enabled=false,updated_by=null,updated_at=now() where id=true;
end $$;

alter role authenticator set pgrst.db_pre_request='public.lbg_maintenance_pre_request';
notify pgrst,'reload config';
notify pgrst,'reload schema';
commit;
