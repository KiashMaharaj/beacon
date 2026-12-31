-- Private, bounded, lazy card derivatives. Apply before enabling worker flag.
begin;
create table beacon_pilot.report_cards(
 report_id uuid primary key references public.pet_reports(id) on delete cascade,
 stamp text not null,
 jpg bytea not null check(octet_length(jpg) between 4 and 196608 and
 substring(jpg from 1 for 3)=decode('ffd8ff','hex'))
);
alter table beacon_pilot.report_cards enable row level security;
revoke all on beacon_pilot.report_cards from public,anon,authenticated,service_role;
-- Never exposed to clients. Worker independently checks the viewer twice.
create function public.private_report_card(target uuid, locator text, expected text default null, payload text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare stamp_now text; picture bytea;
begin
 if locator is null or length(locator)>100 then return null; end if;
 select md5(jsonb_build_array(o.id,o.version,o.updated_at,r.photo_url)::text)
 into stamp_now from public.pet_reports r join storage.objects o on
 o.bucket_id='pet-photos' and o.name=locator
 where r.id=target and r.status='active' and r.kind in ('missing','found')
 and o.version is not null and split_part(locator,'/',1)=r.reporter_id::text
 and right(r.photo_url,length('/storage/v1/object/public/pet-photos/'||locator))='/storage/v1/object/public/pet-photos/'||locator;
 if stamp_now is null or (expected is not null and expected<>stamp_now) then return null; end if;
 if payload is not null then
   if expected is null or length(payload)>262144 then return null; end if;
   insert into beacon_pilot.report_cards values(target,stamp_now,decode(payload,'base64'))
   on conflict(report_id) do update set stamp=excluded.stamp,jpg=excluded.jpg;
 elsif expected is null then
   select jpg into picture from beacon_pilot.report_cards where report_id=target and stamp=stamp_now;
 end if;
 return jsonb_build_object('stamp',stamp_now,'jpg',encode(picture,'base64'));
end $$;
revoke all on function public.private_report_card(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.private_report_card(uuid,text,text,text) to service_role;
commit;
