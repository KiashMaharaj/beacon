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
 check(owner_id<>provider_id)
);
alter table beacon_pilot.pet_links enable row level security;
revoke all on beacon_pilot.pet_links from public,anon,authenticated;
create unique index one_pet_connection on beacon_pilot.pet_links(owner_id,provider_id,pet_key) where revoked_at is null;
create index by_provider on beacon_pilot.pet_links(provider_id,linked_at desc,id) where revoked_at is null;
create function beacon_pilot.connections(op text, target uuid, pet uuid, consent jsonb, pg integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid();
 account_email text:=beacon_pilot.email();
 business_id uuid;
 result jsonb;
 identity_fields jsonb;
begin
 if account_email is null or pg is null or pg not between 0 and 10000 then raise exception 'Unavailable'; end if;
 if op='unlink' then
  update beacon_pilot.pet_links set revoked_at=now() where id=target and owner_id=me and revoked_at is null;
  return to_jsonb(found);
 elsif op in ('mine','roster') then
  select coalesce(jsonb_agg(x.item),'[]') into result from (
   select case when op='mine' then l.snapshot || jsonb_build_object('id',l.id,'active',v.place_id is not null)
    else jsonb_build_object('name',l.snapshot->>'name','species',l.snapshot->>'species') end
    || jsonb_build_object('since',l.linked_at) item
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
