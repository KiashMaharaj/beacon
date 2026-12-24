drop policy profiles_select_all on public.profiles;
drop policy reports_select_all on public.pet_reports;
drop policy sightings_select_all on public.sightings;
revoke all on public.profiles,public.pet_reports,public.sightings,public.flags,public.matches from public,anon;
revoke truncate,references,trigger on public.pet_reports,public.sightings,public.flags from authenticated;
create policy profile_self on public.profiles for select to authenticated using(id=(select auth.uid()));
create policy own_report on public.pet_reports for select to authenticated using(reporter_id=(select auth.uid()));
create policy involved_sighting on public.sightings for select to authenticated using(
 reporter_id=(select auth.uid()) or exists(select from public.pet_reports r where r.id=report_id and r.reporter_id=(select auth.uid())));
create function beacon_pilot.active_report(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.pet_reports where id=target and status='active')
$$;
revoke all on function beacon_pilot.active_report(uuid) from public,anon;
grant execute on function beacon_pilot.active_report(uuid) to authenticated;
alter policy sightings_insert_auth on public.sightings to authenticated with check(
 reporter_id=(select auth.uid()) and beacon_pilot.active_report(report_id));
do $$ declare t text; begin
 for t in select tablename from pg_publication_tables where pubname='supabase_realtime'
 and schemaname='public' and tablename in ('pet_reports','sightings','profiles') loop
 execute format('alter publication supabase_realtime drop table public.%I',t);
 end loop;
end $$;
create index reports_page on public.pet_reports(created_at desc,id desc);
create index reports_by_owner on public.pet_reports(reporter_id,created_at desc);
-- Anonymous previews require an exact ID. Only authenticated members get descriptive fields.
create function beacon_pilot.community_reports(target uuid, before_time timestamptz, before_id uuid)
returns setof jsonb language sql stable security definer set search_path='' as $$
 with viewer as (select auth.uid() uid, public.is_admin() moderator)
 select case when r.reporter_id=v.uid or v.moderator then to_jsonb(r)-'photo_url'
 else jsonb_build_object('id',r.id,'kind',r.kind,'species',r.species,'status',r.status,
 'last_seen_lat',round(r.last_seen_lat::numeric,2),'last_seen_lng',round(r.last_seen_lng::numeric,2),
 'location_label','Approximate area','contact_pref','in_app') ||
 case when v.uid is null then '{}'::jsonb else jsonb_build_object(
 'name',r.name,'breed',r.breed,'colour',r.colour,'size',r.size,'age',r.age,
 'description',r.description,'created_at',r.created_at,'updated_at',r.updated_at,
 'last_seen_at',r.last_seen_at,'still_has_pet',r.still_has_pet) end end ||
 jsonb_build_object('has_photo',v.uid is not null and r.photo_url is not null)
 from public.pet_reports r cross join viewer v
 where (target is not null and r.id=target or target is null and v.uid is not null)
 and (r.status='active' or r.reporter_id=v.uid or v.moderator)
 and (before_time is null or (r.created_at,r.id)<(before_time,before_id))
 order by r.created_at desc,r.id desc limit 25
$$;
create function public.community_reports(target uuid default null,before_time timestamptz default null,before_id uuid default null)
returns setof jsonb language sql stable security definer set search_path='' as $$
 select * from beacon_pilot.community_reports(target,before_time,before_id)
$$;
revoke all on function beacon_pilot.community_reports(uuid,timestamptz,uuid), public.community_reports(uuid,timestamptz,uuid) from public;
grant execute on function public.community_reports(uuid,timestamptz,uuid) to anon,authenticated;
create function beacon_pilot.report_contact(target uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('pref',contact_pref,'value',contact_value) from public.pet_reports
 where id=target and status='active' and contact_consent and auth.uid() is not null
 and (contact_pref='phone' and contact_value ~ '^[+0-9 ()-]{7,25}$'
 or contact_pref='email' and contact_value ~ '^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9.-]+$')
$$;
create function public.report_contact(target uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select beacon_pilot.report_contact(target)
$$;
revoke all on function beacon_pilot.report_contact(uuid),public.report_contact(uuid) from public,anon;
grant execute on function beacon_pilot.report_contact(uuid),public.report_contact(uuid) to authenticated;
update storage.buckets set public=false,file_size_limit=8388608,allowed_mime_types=array['image/jpeg'] where id='pet-photos';
drop policy pet_photos_public_read on storage.objects;
create policy photo_self on storage.objects for select to authenticated using(
 bucket_id='pet-photos' and (storage.foldername(name))[1]=auth.uid()::text);
alter policy pet_photos_insert_own on storage.objects to authenticated with check(
 bucket_id='pet-photos' and name ~ ('^'||auth.uid()::text||'/[a-f0-9-]{36}[.]jpg$'));
