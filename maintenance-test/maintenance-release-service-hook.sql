-- Apply after maintenance-release.sql. Preserve existing service-role API requests.
begin;
grant execute on function public.lbg_maintenance_pre_request() to service_role, authenticator;
notify pgrst,'reload schema';
commit;
