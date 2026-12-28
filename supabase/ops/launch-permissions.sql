-- Append to the candidate or apply once to the already migrated test project.
set local lock_timeout='3s';
create or replace function public.report_owner_targets(p_report uuid)
 returns table(push_token text) language sql stable security definer set search_path='' as $$
 select np.push_token from public.pet_reports r
 join public.notification_prefs np on np.user_id=r.reporter_id
 where r.id=p_report and r.status='active' and r.kind='missing'
 and np.alerts_enabled and np.push_token is not null;
$$;
revoke all on function public.report_owner_targets(uuid) from public,anon,authenticated;
grant execute on function public.report_owner_targets(uuid) to service_role;

alter policy photo_self on storage.objects to authenticated using (
 bucket_id='pet-photos' and (select beacon_pilot.email()) is not null
 and (storage.foldername(name))[1]=(select auth.uid())::text);
alter policy pet_photos_insert_own on storage.objects to authenticated with check (
 bucket_id='pet-photos' and (select beacon_pilot.email()) is not null
 and name ~ ('^'||(select auth.uid())::text||'/[a-f0-9-]{36}[.]jpg$'));
alter policy pet_photos_delete_own on storage.objects to authenticated using (
 bucket_id='pet-photos' and (select beacon_pilot.email()) is not null
 and (storage.foldername(name))[1]=(select auth.uid())::text);
