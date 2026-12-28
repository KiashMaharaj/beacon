set local lock_timeout='3s';
revoke all on function public.admin_list_users(),public.is_admin() from public,anon;
grant execute on function public.admin_list_users(),public.is_admin() to authenticated;
-- Check the live account even when a JWT still names a former moderator.
create or replace function public.is_admin() returns boolean language sql stable
security definer set search_path='' as $$
 select beacon_pilot.email() is not null and exists(
   select 1 from public.profiles p where p.id=auth.uid() and p.is_admin);
$$;
create policy current_profiles on public.profiles as restrictive for all to authenticated
 using ((select beacon_pilot.email()) is not null)
 with check ((select beacon_pilot.email()) is not null);
create policy current_pet_reports on public.pet_reports as restrictive for all to authenticated
 using ((select beacon_pilot.email()) is not null)
 with check ((select beacon_pilot.email()) is not null);
create policy current_sightings on public.sightings as restrictive for all to authenticated
 using ((select beacon_pilot.email()) is not null)
 with check ((select beacon_pilot.email()) is not null);
create policy current_flags on public.flags as restrictive for all to authenticated
 using ((select beacon_pilot.email()) is not null)
 with check ((select beacon_pilot.email()) is not null);
create policy current_matches on public.matches as restrictive for all to authenticated
 using ((select beacon_pilot.email()) is not null)
 with check ((select beacon_pilot.email()) is not null);
-- Profile creation is handled by the auth trigger. Admin status is operator-only.
revoke insert,update,delete,truncate on public.profiles from public,anon,authenticated;
grant update(full_name,avatar_url,phone) on public.profiles to authenticated;
drop policy if exists profiles_insert_own on public.profiles;
alter policy reports_admin_all on public.pet_reports to authenticated;
alter policy sightings_admin_all on public.sightings to authenticated;
alter policy flags_select_admin on public.flags to authenticated;
alter policy flags_delete_admin on public.flags to authenticated;

-- A finder can suggest only their own active find against a different owner's active loss.
revoke insert,update,delete,truncate on public.matches from public,anon,authenticated;
grant insert(found_report_id,missing_report_id,score),update(status) on public.matches to authenticated;
create function beacon_pilot.valid_pair(f uuid,m uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.pet_reports a join public.pet_reports b on a.species=b.species
 where a.id=f and b.id=m and a.kind='found' and b.kind='missing'
 and a.reporter_id=auth.uid() and b.reporter_id<>auth.uid()
 and a.status='active' and b.status='active')
$$;
revoke all on function beacon_pilot.valid_pair(uuid,uuid) from public,anon;
grant execute on function beacon_pilot.valid_pair(uuid,uuid) to authenticated;
alter policy matches_insert_by_finder on public.matches to authenticated
 with check(score between 0 and 100 and status='suggested' and beacon_pilot.valid_pair(found_report_id,missing_report_id));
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
 with member as materialized (
   select beacon_pilot.email() is not null as confirmed
 ), viewer as (
   select case when confirmed then auth.uid() end uid,
     case when confirmed then public.is_admin() else false end moderator from member
 )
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
-- Only confirmed, current identities can reveal opted-in contact details.
-- One row per viewer, no report IDs, contacts or IP addresses retained.
create table beacon_pilot.contact_windows(
 viewer uuid primary key references auth.users(id) on delete cascade,
 since timestamptz not null, attempts int not null
);
alter table beacon_pilot.contact_windows enable row level security;
revoke all on beacon_pilot.contact_windows from public,anon,authenticated;
create or replace function beacon_pilot.report_contact(target uuid) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare allowance int; contact jsonb;
begin
 if beacon_pilot.email() is null then raise exception 'confirmation_required'; end if;
 insert into beacon_pilot.contact_windows as w values(auth.uid(),now(),1)
 on conflict(viewer) do update set
 attempts=case when w.since<=now()-interval '1 hour' then 1 else w.attempts+1 end,
 since=case when w.since<=now()-interval '1 hour' then now() else w.since end
 where w.attempts<12 or w.since<=now()-interval '1 hour'
 returning attempts into allowance;
 if allowance is null then raise exception 'contact_limit'; end if;
 select jsonb_build_object('pref',contact_pref,'value',contact_value) into contact
 from public.pet_reports where id=target and status='active' and contact_consent
 and (contact_pref='phone' and contact_value ~ '^[+0-9 ()-]{7,25}$'
 or contact_pref='email' and contact_value ~ '^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9.-]+$');
 return contact;
end $$;
alter function public.report_contact(uuid) volatile;
-- Transient affirmative input, consumed before storage. An old true consent
-- carried forward by PATCH cannot authorize a different phone or email.
alter table public.pet_reports add column confirm_contact_change boolean not null default false;
create function beacon_pilot.guard_report_contact() returns trigger language plpgsql
security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' then
   if old.reporter_id is distinct from new.reporter_id then
     raise exception 'Report ownership cannot change';
   end if;
   if row(new.contact_pref,new.contact_value,new.contact_consent)
      is not distinct from row(old.contact_pref,old.contact_value,old.contact_consent) then
     new.confirm_contact_change:=false;
     return new;
   end if;
 end if;
 if new.contact_pref='in_app' or not new.contact_consent then
   new.contact_consent:=false;
   new.contact_value:=null;
   new.contact_pref:='in_app';
 else
   if new.reporter_id is distinct from auth.uid() or
      (tg_op='UPDATE' and not new.confirm_contact_change) then
     raise exception 'Fresh owner consent required';
   end if;
   if new.contact_value is null or length(new.contact_value)>120 or not (
     (new.contact_pref='phone' and new.contact_value ~ '^[+0-9 ()-]{7,25}$' and length(regexp_replace(new.contact_value,'[^0-9]','','g'))>=7)
     or (new.contact_pref='email' and new.contact_value ~ '^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9.-]+[.][a-zA-Z]{2,}$')
   ) then raise exception 'Invalid shared contact'; end if;
 end if;
 new.confirm_contact_change:=false;
 return new;
end $$;
revoke all on function beacon_pilot.guard_report_contact() from public,anon,authenticated;
create trigger guard_report_contact before insert or update on public.pet_reports
 for each row execute function beacon_pilot.guard_report_contact();

-- Require the existing checkpoint and the private bucket before commit.
do $$
begin
 if not exists(select from storage.buckets where id='pet-photos' and public=false)
 or exists(select from pg_publication_tables where pubname='supabase_realtime'
   and schemaname='public' and tablename in ('profiles','pet_reports','sightings'))
 or has_table_privilege('anon','public.pet_reports','select')
 or exists(select from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname in ('nearby_push_targets','report_owner_targets')
   and (has_function_privilege('anon',p.oid,'execute') or has_function_privilege('authenticated',p.oid,'execute')))
 or exists(select from pg_policies where schemaname='public' and tablename='pet_reports'
   and cmd in ('SELECT','ALL') and permissive='PERMISSIVE' and policyname not in ('own_report','reports_admin_all'))
 then raise exception 'Report privacy checks failed'; end if;
end $$;
