-- Stage after 0018. Identity consent deliberately outlives the invitation.
begin;
create table beacon_pilot.pet_links (
 id uuid primary key default gen_random_uuid(),
 source_request uuid not null unique,
 owner_id uuid not null references auth.users on delete cascade,
 provider_id uuid not null references auth.users on delete cascade,
 pet_key uuid not null,
 snapshot jsonb not null,
 linked_at timestamptz not null default now(),
 revoked_at timestamptz,
 version uuid not null default gen_random_uuid(),
 service_allowed boolean not null default false,
 missing_until timestamptz,
 last_sent timestamptz,
 due date,
 check(owner_id<>provider_id)
);
alter table beacon_pilot.pet_links enable row level security;
revoke all on beacon_pilot.pet_links from public,anon,authenticated;
create unique index one_pet_connection on beacon_pilot.pet_links(owner_id,provider_id,pet_key) where revoked_at is null;
create index by_provider on beacon_pilot.pet_links(provider_id,linked_at desc,id) where revoked_at is null;
create index recent_service on beacon_pilot.pet_links(provider_id,last_sent) where last_sent is not null;
create function beacon_pilot.connections(op text, target uuid, pet uuid, consent jsonb, pg integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid();
 account_email text:=beacon_pilot.email();
 business_id uuid;
 link beacon_pilot.pet_links%rowtype;
 today date:=(now() at time zone 'Africa/Johannesburg')::date;
 chosen date;
 verified boolean;
 result jsonb;
 identity_fields jsonb;
begin
 if account_email is null or pg is null or pg not between 0 and 10000 then raise exception 'Unavailable'; end if;
 if op='unlink' then
  update beacon_pilot.pet_links set revoked_at=now() where id=target and owner_id=me and revoked_at is null;
  return to_jsonb(found);
 elsif op in ('enable','disable','missing','clear','send','withdraw','dismiss','disconnect') then
  select * into link from beacon_pilot.pet_links where id=target and revoked_at is null
   and me in (owner_id,provider_id) for update;
  if not found or consent->>'version' is distinct from link.version::text then return 'false'; end if;
  select exists(select from beacon_pilot.directory d
   join public.provider_profiles b on b.account=d.account and b.business=d.approved_name
   join public.verified_places v on v.place_id=d.place_id and v.valid_until>now()
   where d.account=link.provider_id and d.place_id=link.snapshot->>'place'
    and d.approved_name=link.snapshot->>'business' and b.sector=link.snapshot->>'sector') into verified;
  if me=link.owner_id and op in ('enable','disable','missing','clear','dismiss') then
   if op in ('enable','missing') and not verified then return 'false'; end if;
   update beacon_pilot.pet_links set
    service_allowed=case when op in ('enable','disable') then op='enable' else service_allowed end,
    missing_until=case when op='missing' then now()+interval '7 days' when op='clear' then null else missing_until end,
    due=case when op in ('disable','dismiss') then null else due end,
    version=gen_random_uuid() where id=target;
  elsif me=link.provider_id and op='send' and verified and link.service_allowed then
   if consent->>'due' is null or consent->>'due' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or (consent-'version'-'due') <> '{}'::jsonb then return 'false'; end if;
   chosen:=(consent->>'due')::date;
   if chosen not between today and today+90 or link.due>=today or link.last_sent>now()-interval '7 days' then return 'false'; end if;
   perform pg_advisory_xact_lock(hashtextextended(me::text,42));
   if (select count(*) from beacon_pilot.pet_links where provider_id=me and last_sent>now()-interval '24 hours')>=20
    or exists(select from beacon_pilot.pet_links where provider_id=me and owner_id=link.owner_id and pet_key=link.pet_key and last_sent>now()-interval '7 days') then return 'false'; end if;
   update beacon_pilot.pet_links set due=chosen,last_sent=now(),version=gen_random_uuid() where id=target;
  elsif me=link.provider_id and op in ('withdraw','disconnect') then
   update beacon_pilot.pet_links set due=null,version=gen_random_uuid(),
    revoked_at=case when op='disconnect' then now() else null end where id=target;
  else return 'false';
  end if;
  return 'true';
 elsif op in ('mine','roster') then
  select coalesce(jsonb_agg(x.item),'[]') into result from (
   select case when op='mine' then l.snapshot || jsonb_build_object('id',l.id,'active',v.place_id is not null)
    else jsonb_build_object('name',l.snapshot->>'name','species',l.snapshot->>'species') end
    || jsonb_build_object('since',l.linked_at,'id',l.id,'version',l.version,'service',l.service_allowed,
      'missing',case when l.missing_until>now() then l.missing_until end,
      'due',case when l.service_allowed and l.due>=today and v.place_id is not null then l.due end) item
   from beacon_pilot.pet_links l
   left join beacon_pilot.directory d on d.account=l.provider_id and d.place_id=l.snapshot->>'place'
    and d.approved_name=l.snapshot->>'business'
   left join public.provider_profiles b on b.account=d.account and b.business=d.approved_name and b.sector=l.snapshot->>'sector'
   left join public.verified_places v on v.place_id=d.place_id and v.valid_until>now() and b.account is not null
   where l.revoked_at is null and ((op='mine' and l.owner_id=me) or
     (op='roster' and l.provider_id=me and v.place_id is not null))
   order by l.linked_at desc,l.id limit 26 offset pg*25
  ) x;
  return result;
 elsif op in ('offer','review','link') then
  select r.provider_id,jsonb_build_object('business',b.business,'sector',b.sector,'place',d.place_id)
   into business_id,result
   from public.care_requests r join beacon_pilot.invites i on i.request_id=r.id
   join beacon_pilot.directory d on d.account=r.provider_id and d.approved_name=r.business
   join public.provider_profiles b on b.account=d.account and b.business=d.approved_name
   join public.verified_places v on v.place_id=d.place_id and v.valid_until>now()
   where r.id=target and r.expires_at>now()
    and not exists(select from beacon_pilot.pet_links where source_request=target)
    and ((op='offer' and r.provider_id=me and i.accepted_at is null and r.stage='Requested')
     or (op<>'offer' and r.provider_id<>me and i.recipient=me and r.owner_email=account_email))
   for share of r,i,d,b,v;
  if not found or op<>'link' then return result; end if;
  select jsonb_build_object('name',p->>'name','species',p->>'species') into identity_fields
   from public.pet_care c cross join lateral jsonb_array_elements(c.pets) p
   where c.owner_id=me and p->>'id'=pet::text and length(trim(p->>'name')) between 1 and 60
    and p->>'species' in ('dog','cat','other') for share of c;
  if identity_fields is null or consent is distinct from (result || identity_fields) then return null; end if;
  insert into beacon_pilot.pet_links(source_request,owner_id,provider_id,pet_key,snapshot)
   values(target,me,business_id,pet,consent) on conflict do nothing;
  return to_jsonb(found);
 end if;
 raise exception 'Unavailable';
end$$;
create function public.pet_connections(op text,target uuid,pet uuid,consent jsonb,pg integer)
returns jsonb language sql security invoker set search_path='' as $$
 select beacon_pilot.connections(op,target,pet,consent,pg)
$$;
revoke all on function beacon_pilot.connections(text,uuid,uuid,jsonb,integer),public.pet_connections(text,uuid,uuid,jsonb,integer) from public,anon;
grant execute on function beacon_pilot.connections(text,uuid,uuid,jsonb,integer),public.pet_connections(text,uuid,uuid,jsonb,integer) to authenticated;
commit;
