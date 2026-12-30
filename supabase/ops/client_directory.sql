-- Stage after the connected reports release. No changes to legacy shares or links.
begin;
create table beacon_pilot.client_invites(
 id uuid primary key default gen_random_uuid(),
 provider uuid not null references auth.users on delete cascade,
 email text not null,
 identity jsonb not null,
 created timestamptz not null default now(),
 expires timestamptz not null default now()+interval '7 days',
 state text not null default 'Pending' check(state in ('Pending','Declined','Cancelled','Connected')),
 link_id uuid unique references beacon_pilot.pet_links on delete cascade,
 client_name text,
 portrait text check(length(portrait)=16384 and portrait ~ '^[A-Za-z0-9+/]+$')
);
create index client_queue on beacon_pilot.client_invites(provider,created desc,id);
create table beacon_pilot.client_visits(
 link_id uuid not null references beacon_pilot.pet_links on delete cascade,
 visited date not null,
 service text not null check(service in ('Consultation','Grooming','Boarding','Daycare','Other')),
 logged timestamptz not null default now(),
 primary key(link_id,visited,service)
);
alter table beacon_pilot.client_invites enable row level security;
alter table beacon_pilot.client_visits enable row level security;
revoke all on beacon_pilot.client_invites,beacon_pilot.client_visits from public,anon,authenticated;

create function beacon_pilot.client_identity(actor uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('business',p.business,'sector',p.sector,'place',d.place_id)
 from public.provider_profiles p join beacon_pilot.directory d on d.account=p.account and d.approved_name=p.business
 join public.verified_places v on v.place_id=d.place_id and v.valid_until>now()
 join auth.users u on u.id=p.account and u.email_confirmed_at is not null and u.deleted_at is null and u.is_anonymous is not true and (u.banned_until is null or u.banned_until<=now())
 where p.account=actor
$$;
revoke all on function beacon_pilot.client_identity(uuid) from public,anon,authenticated;
create function beacon_pilot.client_desk(op text, args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); mail text:=beacon_pilot.email();
 ident jsonb:=beacon_pilot.client_identity(me);
 target uuid:=(args->>'id')::uuid;
 recipient text:=lower(trim(args->>'email'));
 inv beacon_pilot.client_invites%rowtype;
 rel beacon_pilot.pet_links%rowtype;
 today date:=(now() at time zone 'Africa/Johannesburg')::date;
 day_in date;
 chosen uuid:=(args->>'pet')::uuid;
 display_name text:=trim(args->>'client');
 approved jsonb;
 result jsonb;
 pg integer:=coalesce((args->>'page')::integer,0);
 term text:=lower(trim(coalesce(args->>'term','')));
begin
 if mail is null or pg not between 0 and 10000 or length(term)>100 or octet_length(args::text)>18500 then raise exception 'Unavailable'; end if;
 if op in ('preview','accept','decline') then
  select * into inv from beacon_pilot.client_invites where id=target and email=mail and provider<>me
   and state='Pending' and expires>now() for update;
  if not found or beacon_pilot.client_identity(inv.provider) is distinct from inv.identity then return null; end if;
  if op='preview' then return inv.identity||jsonb_build_object('expires',inv.expires); end if;
  if op='decline' then
   update beacon_pilot.client_invites set state='Declined' where id=target;
   return 'true';
  end if;
  if display_name is null or length(display_name) not between 1 and 60 or args->'agree' is distinct from 'true'::jsonb then return null; end if;
  select inv.identity||jsonb_build_object('name',p->>'name','species',p->>'species') into approved
   from public.pet_care c cross join lateral jsonb_array_elements(c.pets) p
   where c.owner_id=me and p->>'id'=chosen::text and length(trim(p->>'name')) between 1 and 60
   and p->>'species' in ('dog','cat','other') for share of c;
  if approved is null or approved is distinct from args->'identity' then return null; end if;
  insert into beacon_pilot.pet_links(source_request,owner_id,provider_id,pet_key,snapshot)
   values(target,me,inv.provider,chosen,approved||jsonb_build_object('client',display_name,'shared_photo',args->>'portrait' is not null)) on conflict do nothing returning * into rel;
  if not found then return null; end if;
  update beacon_pilot.client_invites set state='Connected',link_id=rel.id,client_name=display_name,portrait=args->>'portrait' where id=target;
  return 'true';
 end if;
 if op='cancel' then
  update beacon_pilot.client_invites set state='Cancelled' where id=target and provider=me and state='Pending';
  return to_jsonb(found);
 end if;
 if ident is null then return null; end if;
 if op in ('create','visit') and not exists(select from beacon_pilot.plans where account=me and started+interval '2160 hours'>now()) then return null; end if;
 if op='create' then
  if recipient is null or length(recipient)>254 or recipient=mail or recipient !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text,73));
  if (select count(*) from beacon_pilot.client_invites where provider=me and created>now()-interval '1 day')>=30
    or exists(select from beacon_pilot.client_invites where provider=me and email=recipient and state='Pending' and expires>now() and identity=ident) then return null; end if;
  insert into beacon_pilot.client_invites(provider,email,identity) values(me,recipient,ident) returning id into target;
  return to_jsonb(target);
 elsif op='queue' then
  select coalesce(jsonb_agg(x),'[]') into result from (
   select i.id,i.expires,case when i.state='Pending' and i.expires<=now() then 'Expired'
    when i.state='Connected' and l.revoked_at is not null then 'Disconnected' else i.state end as state,
    case when i.state='Pending' and i.expires>now() then i.email end as email
   from beacon_pilot.client_invites i left join beacon_pilot.pet_links l on l.id=i.link_id
   where i.provider=me and i.identity=ident
   order by (i.state='Pending' and i.expires>now()) desc,i.created desc,i.id limit 21 offset pg*20
  ) x;
  return result;
 elsif op='visit' then
  select * into rel from beacon_pilot.pet_links where id=target and provider_id=me and revoked_at is null and snapshot @> ident for update;
  day_in:=(args->>'day')::date;
  if rel.id is null or rel.version::text is distinct from args->>'version' or day_in is null or day_in not between (rel.linked_at at time zone 'Africa/Johannesburg')::date and today then return null; end if;
  insert into beacon_pilot.client_visits(link_id,visited,service) values(target,day_in,args->>'service') on conflict do nothing;
  return to_jsonb(found);
 elsif op='list' then
  -- Aggregate only the active relationships for this verified practice, before filtering.
  with linked as materialized (
   select l.* from beacon_pilot.pet_links l
   where l.provider_id=me and l.revoked_at is null and l.snapshot @> ident
  ), pet_stats as (
   select l.id,max(v.visited) last_visit,count(distinct v.visited) pet_days
   from linked l left join beacon_pilot.client_visits v on v.link_id=l.id group by l.id
  ), clients as (
   select l.owner_id,count(distinct v.visited) as total
   from linked l join beacon_pilot.client_visits v on v.link_id=l.id
   where l.snapshot ? 'client' group by l.owner_id
  )
  select coalesce(jsonb_agg(x),'[]') into result from (
   select l.id,l.version,l.snapshot->>'name' as name,l.snapshot->>'species' as species,
    i.client_name as client,i.portrait,l.linked_at as since,l.service_allowed as service,
    case when l.missing_until>now() then l.missing_until end as missing,
    dates.next_date as due,h.last_visit,h.pet_days,
    case when i.client_name is not null then coalesce(c.total,0) end as client_days,
    case when target=l.id then (select jsonb_agg(v order by v.visited desc,v.service) from (
      select visited,service,dense_rank() over(order by visited desc) as day_num
      from beacon_pilot.client_visits where link_id=l.id
    ) v where v.day_num between pg*10+1 and pg*10+10) end as history
   from linked l left join beacon_pilot.client_invites i on i.link_id=l.id
   left join clients c on c.owner_id=l.owner_id
   join pet_stats h on h.id=l.id
   cross join lateral (select case when l.service_allowed and (h.last_visit is null or l.due>h.last_visit) then l.due end as next_date) dates
   where (target is null or l.id=target)
    and strpos(lower(concat_ws(' ',l.snapshot->>'name',i.client_name,l.snapshot->>'species')),term)>0
    and case args->>'filter' when 'new' then h.last_visit is null when 'due' then dates.next_date>=today
     when 'today' then dates.next_date=today
     when 'past' then dates.next_date<today
     when 'repeat' then i.client_name is not null and c.total>=2
     when 'eligible' then l.service_allowed and l.due is null else true end
   order by case when args->>'sort'='recent' then h.last_visit end desc nulls last,
     case when args->>'sort'='due' then dates.next_date end nulls last,
     lower(l.snapshot->>'name'),l.id limit 21 offset (case when target is null then pg*20 else 0 end)
  ) x;
  return result;
 end if;
 raise exception 'Unavailable';
end$$;
create function public.client_desk(op text,args jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select beacon_pilot.client_desk(op,args)
$$;
revoke all on function public.client_desk(text,jsonb),beacon_pilot.client_desk(text,jsonb) from public,anon;
grant execute on function public.client_desk(text,jsonb),beacon_pilot.client_desk(text,jsonb) to authenticated;
commit;
