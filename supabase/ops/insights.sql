-- Apply after the client directory. No bootstrap grant or change to moderation.
begin;
create table beacon_pilot.insight_access(
 id uuid primary key default gen_random_uuid(), account uuid not null,
 binding bytea not null, label text not null check(length(label) between 1 and 36),
 is_owner boolean not null default false, issuer uuid references beacon_pilot.insight_access(id),
 issued timestamptz not null default now(), token_hash bytea unique, accepted timestamptz, revoked timestamptz,
 check(case when is_owner then issuer is null and accepted is not null else issuer is not null end)
);
create unique index insight_one_active on beacon_pilot.insight_access(account) where revoked is null;
create unique index insight_one_owner on beacon_pilot.insight_access(is_owner) where is_owner and revoked is null;
create table beacon_pilot.insight_audit(actor uuid not null, at_time timestamptz not null default now(), action text not null, ref uuid);
alter table beacon_pilot.insight_access enable row level security;
alter table beacon_pilot.insight_audit enable row level security;
revoke all on beacon_pilot.insight_access, beacon_pilot.insight_audit from public,anon,authenticated;

create function beacon_pilot.insights(op text,arg text,tag text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); mail text:=beacon_pilot.email(); seat beacon_pilot.insight_access;
 target uuid; secret uuid; ref uuid; result jsonb;
begin
 if me is null or mail is null or auth.jwt()->>'aal' is distinct from 'aal2'
 or not exists(select from auth.sessions s where s.user_id=me and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now()))
 or not exists(select from auth.mfa_factors f where f.user_id=me and f.status='verified' and f.factor_type='totp')
 then return null; end if;
 if op='accept' and length(arg)=36 then
   update beacon_pilot.insight_access a set accepted=now(),token_hash=null
   where a.account=me and a.binding=sha256(convert_to(mail,'UTF8'))
   and a.token_hash=sha256(convert_to(arg,'UTF8')) and a.revoked is null and a.accepted is null
   and not a.is_owner and a.issued>now()-interval '24 hours'
   and exists(select from beacon_pilot.insight_access o where o.is_owner and o.revoked is null and o.id=a.issuer)
   returning a.id into ref;
   if ref is null then return null; end if;
   insert into beacon_pilot.insight_audit values(me,now(),'accept',ref);
   return 'true';
 end if;
 select * into seat from beacon_pilot.insight_access a where a.account=me and a.revoked is null
 and a.accepted is not null and a.binding=sha256(convert_to(mail,'UTF8'))
 and (a.is_owner or exists(select from beacon_pilot.insight_access o where o.id=a.issuer and o.is_owner and o.revoked is null)) for share;
 if not found then return null; end if;
 if op='invite' and seat.is_owner and length(trim(tag)) between 1 and 36 and length(arg)<=254 then
   perform pg_advisory_xact_lock(7124819);
   if (select count(*) from beacon_pilot.insight_access where revoked is null)>=51
     or (select count(*) from beacon_pilot.insight_access where issued>now()-interval '1 hour')>=30 then return null; end if;
   select id into target from auth.users where lower(email)=lower(trim(arg)) and id<>me
    and email_confirmed_at is not null and deleted_at is null and is_anonymous is false and (banned_until is null or banned_until<=now());
   if target is null then return null; end if;
   secret:=gen_random_uuid();
   insert into beacon_pilot.insight_access(account,binding,label,issuer,token_hash)
    values(target,sha256(convert_to(lower(trim(arg)),'UTF8')),trim(tag),seat.id,sha256(convert_to(secret::text,'UTF8')))
    on conflict do nothing returning id into ref;
   if ref is null then return null; end if;
   result:=to_jsonb(secret);
 elsif op='revoke' and seat.is_owner then
   update beacon_pilot.insight_access set revoked=now(),token_hash=null
    where id::text=arg and issuer=seat.id and not is_owner and revoked is null returning id into ref;
   if ref is null then return null; end if;
   result:='true';
 elsif op='read' then
   ref:=seat.id;
   select jsonb_build_object('owner',seat.is_owner,'asOf',now(),
    'accounts',count(*),'confirmed',count(*) filter(where email_confirmed_at is not null),
    'recent',count(*) filter(where last_sign_in_at>=now()-interval '30 days'),
    'newAccounts',count(*) filter(where created_at>=now()-interval '30 days'),
    'pets',(select coalesce(sum(jsonb_array_length(pets)),0) from public.pet_care),
    'owners',(select count(*) from public.pet_care where jsonb_array_length(pets)>0),
    'species',(select jsonb_build_array(count(*) filter(where pet->>'species'='dog'),count(*) filter(where pet->>'species'='cat'),count(*) filter(where coalesce(pet->>'species','') not in ('cat','dog'))) from public.pet_care cross join lateral jsonb_array_elements(pets) pet),
    'connected',(select jsonb_build_array(count(distinct owner_id),count(distinct provider_id),count(*) filter(where linked_at>=now()-interval '30 days')) from beacon_pilot.pet_links where revoked_at is null),
    'logging',(select count(distinct provider_id) from beacon_pilot.pet_links l join beacon_pilot.client_visits v on l.id=v.link_id where l.revoked_at is null and v.logged>=now()-interval '30 days'),
    'sectors',(select coalesce(jsonb_object_agg(sector,n),'{}') from (select sector,count(*) n from public.provider_profiles group by sector) a),
    'cohorts',(select jsonb_agg(jsonb_build_array(bucket,n,owners,providers) order by bucket desc) from (
       select i bucket,count(u.id) n,count(c.owner_id) owners,count(b.account) providers from generate_series(0,3) i
       left join auth.users u on u.created_at>now()-(i+1)*interval '7 days' and u.created_at<=now()-i*interval '7 days' and u.deleted_at is null and not u.is_anonymous
       left join public.pet_care c on c.owner_id=u.id and jsonb_array_length(c.pets)>0
       left join public.provider_profiles b on b.account=u.id group by i) weeks),
    'links',(select count(*) from beacon_pilot.pet_links where revoked_at is null),
    'providers',(select count(*) from public.provider_profiles),
    'verifiedBusinesses',(select count(*) from public.provider_profiles p join beacon_pilot.directory d on d.account=p.account and d.approved_name=p.business join public.verified_places v using(place_id) where v.valid_until>now()),
    'confirmedVisits',(select count(*) from beacon_pilot.activity where confirmed is not null and cancelled is null),
    'opted',(select count(*) from beacon_pilot.preferences f join public.provider_profiles p using(account) where f.provider_opt),
    'verified',(select coalesce(jsonb_agg(place_id),'[]') from public.verified_places where valid_until>now()),
    'reports',(select jsonb_build_array(count(*) filter(where status='active' and kind='missing'),count(*) filter(where status='active' and kind='found'),count(*) filter(where status='reunited')) from public.pet_reports),
    'team',case when seat.is_owner then (select coalesce(jsonb_agg(jsonb_build_object('id',id,'label',label,
       'state',case when accepted is not null then 'Active' when issued<=now()-interval '24 hours' then 'Expired' else 'Pending' end) order by issued),'[]')
       from beacon_pilot.insight_access where issuer=seat.id and revoked is null) else '[]'::jsonb end)
    into result from auth.users where deleted_at is null and is_anonymous is false;
 else return null; end if;
 insert into beacon_pilot.insight_audit values(me,now(),op,ref);
 return result;
end $$;
create function public.insights(op text,arg text default '',tag text default '') returns jsonb language sql security invoker set search_path='' as $$
 select beacon_pilot.insights(op,arg,tag)
$$;
revoke all on function public.insights(text,text,text),beacon_pilot.insights(text,text,text) from public,anon;
grant execute on function public.insights(text,text,text),beacon_pilot.insights(text,text,text) to authenticated;
commit;
