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

-- Queue only legacy-format object keys in the original author's folder.
-- A moderator can delete a report but cannot nominate an arbitrary object.
create table beacon_pilot.retired_images(
 object_key text primary key, eligible_at timestamptz not null default now()+interval '24 hours'
);
create index retired_due on beacon_pilot.retired_images(eligible_at);
alter table beacon_pilot.retired_images enable row level security;
revoke all on beacon_pilot.retired_images from public,anon,authenticated;
create function beacon_pilot.image_key(locator text, author uuid) returns text
language sql immutable strict set search_path='' as $$
 select substring(locator from ('^https://[^/]+/storage/v1/object/public/pet-photos/('||
 author::text||'/[0-9a-f-]{36}[.](?:jpeg|jpg|webp|png))$'))
$$;
create index report_image_keys on public.pet_reports(beacon_pilot.image_key(photo_url,reporter_id));
create index sighting_image_keys on public.sightings(beacon_pilot.image_key(photo_url,reporter_id));
create function beacon_pilot.retire_image() returns trigger
language plpgsql security definer set search_path='' as $$
declare prior text; following text;
begin
 if tg_op<>'DELETE' then
   following:=beacon_pilot.image_key(new.photo_url,new.reporter_id);
   if following is not null then
     perform pg_advisory_xact_lock(hashtextextended(following,7));
     if exists(select from beacon_pilot.retired_images where object_key=following) then
       raise exception 'Please upload a fresh photo';
     end if;
   end if;
 end if;
 if tg_op<>'INSERT' then
   prior:=beacon_pilot.image_key(old.photo_url,old.reporter_id);
   if prior is not null and prior is distinct from following then
     perform pg_advisory_xact_lock(hashtextextended(prior,7));
     insert into beacon_pilot.retired_images(object_key) values(prior) on conflict do nothing;
   end if;
 end if;
 return null;
end $$;
create trigger report_image_retirement after insert or update of photo_url,reporter_id or delete on public.pet_reports
 for each row execute function beacon_pilot.retire_image();
create trigger sighting_image_retirement after insert or update of photo_url,reporter_id or delete on public.sightings
 for each row execute function beacon_pilot.retire_image();
create function public.retired_photos() returns table(object_key text)
language sql stable security definer set search_path='' as $$
 select q.object_key from beacon_pilot.retired_images q
 where q.eligible_at<=now()
 and not exists(select from public.pet_reports r where beacon_pilot.image_key(r.photo_url,r.reporter_id)=q.object_key)
 and not exists(select from public.sightings s where beacon_pilot.image_key(s.photo_url,s.reporter_id)=q.object_key)
 order by q.eligible_at limit 50
$$;
create function public.finish_retired_photo(removed_key text) returns void
language sql security definer set search_path='' as $$
 delete from beacon_pilot.retired_images where object_key=removed_key and eligible_at<=now()
$$;
revoke all on function public.retired_photos(),public.finish_retired_photo(text),beacon_pilot.retire_image() from public,anon,authenticated;
grant execute on function public.retired_photos(),public.finish_retired_photo(text) to service_role;
