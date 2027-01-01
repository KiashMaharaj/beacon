-- Apply after pet_family.sql. No pet copies, backfill or change to owner book grants.
begin;
create table beacon_pilot.households(
 owner_id uuid primary key references auth.users on delete cascade,
 name text not null check(length(name) between 1 and 42)
);
create table beacon_pilot.household_invites(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references beacon_pilot.households on delete cascade,
 links uuid[] not null check(cardinality(links) between 1 and 12),
 created timestamptz not null default now()
);
create index household_by_owner on beacon_pilot.household_invites(owner_id);
create index household_by_link on beacon_pilot.household_invites using gin(links);
alter table beacon_pilot.households enable row level security;
alter table beacon_pilot.household_invites enable row level security;
revoke all on beacon_pilot.households,beacon_pilot.household_invites from public,anon,authenticated;
-- Only this dispatcher may accept grouped links. Keep existing per-pet RLS, stamps and locks.
revoke execute on function beacon_pilot.family(text,jsonb) from authenticated;
create function beacon_pilot.household(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); mail text:=beacon_pilot.email(); title text:=btrim(args->>'name');
 g beacon_pilot.household_invites; item jsonb; choice jsonb; ids uuid[]:='{}'; lid uuid;
 scope jsonb:='[]'; result jsonb; nick text; deadline timestamptz;
begin
 if mail is null or not exists(select from auth.sessions s where s.user_id=me and s.id=(auth.jwt()->>'session_id')::uuid
   and (s.not_after is null or s.not_after>clock_timestamp())) then return null; end if;
 if op in ('list','manage','view','given','revoke','leave') then
   return beacon_pilot.family(op,args);
 end if;
 if op='name' then
   if coalesce(length(title),0) not between 1 and 42 or title ~ '[[:cntrl:]]' then return null; end if;
   insert into beacon_pilot.households values(me,title) on conflict(owner_id) do update set name=excluded.name;
   return 'true';
 end if;
 if op='house' then
   with visible as (
    select i.id,i.created,h.name,l.id as link,l.owner_id,l.label,l.recipient,l.accepted,l.pet_id,
      p->>'name' as animal,p->>'species' as species,d.task
    from beacon_pilot.family_links l
    join beacon_pilot.household_invites i on i.owner_id=l.owner_id and i.links @> array[l.id]
    join beacon_pilot.households h on h.owner_id=i.owner_id
    join public.pet_care c on c.owner_id=l.owner_id join auth.users u on u.id=l.owner_id
    cross join lateral jsonb_array_elements(c.pets) p
    left join lateral (select t as task from jsonb_array_elements(p->'events') t
      where jsonb_typeof(t->'treatment')='object' and t->>'done' is null order by t->>'date' limit 1) d on true
    where p->>'id'=l.pet_id::text and l.ended is null and (l.accepted is not null or l.expires>now())
     and (l.owner_id=me or (l.recipient=mail and l.member_id=me and l.accepted is not null))
     and u.deleted_at is null and u.email_confirmed_at is not null and u.is_anonymous is false and (u.banned_until is null or u.banned_until<=now())
   ), groups as (
    select owner_id,created,jsonb_build_object('id',id,'label',label,'name',name,
      'accepted',accepted is not null,'email',case when owner_id=me then recipient end,
      'pets',jsonb_agg(jsonb_build_object('id',link,'name',animal,'species',species,
       'next',task->>'date','title',coalesce(nullif(task#>>'{treatment,product}',''),task#>>'{treatment,category}')) order by link)) as info
    from visible group by id,owner_id,created,label,name,recipient,(accepted is not null)
   )
   select jsonb_build_object('name',(select name from beacon_pilot.households where owner_id=me),
    'members',coalesce(jsonb_agg(info order by created) filter(where owner_id=me),'[]'),
    'shared',coalesce(jsonb_agg(info order by created) filter(where owner_id<>me),'[]')) into result from groups;
   return result;
 end if;
 if op='offer' then
   if args->'agree' is distinct from 'true'::jsonb or jsonb_typeof(args->'pets') is distinct from 'array'
      or jsonb_array_length(args->'pets') not between 1 and 12 then return null; end if;
   perform 1 from public.pet_care where owner_id=me for update;
   if not exists(select from beacon_pilot.households where owner_id=me) then return null; end if;
   -- A second invitation must not silently extend an existing member's scope.
   if exists(select from beacon_pilot.family_links where owner_id=me and ended is null and (accepted is not null or expires>now())
      and (recipient=lower(btrim(args->>'email')) or lower(label)=lower(btrim(args->>'label')))) then return null; end if;
   for choice in select * from jsonb_array_elements(args->'pets') loop
     if not exists(select from public.pet_care c cross join lateral jsonb_array_elements(c.pets) p
       where c.owner_id=me and p->>'id'=choice->>'id' and p->>'name'=choice->>'name' and p->>'species'=choice->>'species') then raise exception 'Changed selection'; end if;
     item:=beacon_pilot.family('invite',args||jsonb_build_object('pet',choice->>'id'));
     if item is null then raise exception 'Unavailable selection'; end if;
     ids:=array_append(ids,(item#>>'{}')::uuid);
   end loop;
   insert into beacon_pilot.household_invites(owner_id,links) values(me,ids) returning id into lid;
   return to_jsonb(lid);
 end if;
 if op is null or op not in ('review','join','end') then return null; end if;
 select * into g from beacon_pilot.household_invites i where i.id=(args->>'id')::uuid
 and ((op='end' and i.owner_id=me) or exists(select from beacon_pilot.family_links l
   where l.id=any(i.links) and l.recipient=mail and l.ended is null and (l.member_id=me or l.member_id is null)));
 if not found then return null; end if;
 perform 1 from public.pet_care where owner_id=g.owner_id for update;
 if op='end' then
   update beacon_pilot.family_links set ended=clock_timestamp() where id=any(g.links) and owner_id=g.owner_id and ended is null
     and (owner_id=me or (recipient=mail and (member_id=me or member_id is null)));
   return to_jsonb(found);
 end if;
 select name into title from beacon_pilot.households where owner_id=g.owner_id for share;
 foreach lid in array g.links loop
   item:=beacon_pilot.family('preview',jsonb_build_object('id',lid));
   if item is null then return null; end if;
   nick:=item->>'label'; deadline:=(item->>'expires')::timestamptz;
   scope:=scope||jsonb_build_array(jsonb_build_object('name',item->>'name','species',item->>'species'));
 end loop;
 result:=jsonb_build_object('name',title,'label',nick,'pets',scope,'expires',deadline);
 if op='review' then return result; end if;
 if args->'agree' is distinct from 'true'::jsonb or args->'review' is distinct from result then return null; end if;
 for n in 1..cardinality(g.links) loop
   if beacon_pilot.family('accept',scope->(n-1)||jsonb_build_object('id',g.links[n],'agree',true)) is null then raise exception 'Changed invitation'; end if;
 end loop;
 return to_jsonb(g.id);
exception when raise_exception or invalid_text_representation or unique_violation then return null;
end $$;
create or replace function public.pet_family(op text,args jsonb) returns jsonb language sql security invoker set search_path=''
as $$ select beacon_pilot.household(op,args) $$;
revoke all on function beacon_pilot.household(text,jsonb),public.pet_family(text,jsonb) from public,anon,authenticated;
grant execute on function beacon_pilot.household(text,jsonb),public.pet_family(text,jsonb) to authenticated;
commit;
