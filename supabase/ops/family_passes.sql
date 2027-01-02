-- After household.sql. No changes to existing invitations or pet records.
begin;
create table beacon_pilot.family_passes (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references beacon_pilot.households(owner_id) on delete cascade,
 digest bytea unique not null,
 nickname text not null,
 pets uuid[] not null check(cardinality(pets) between 1 and 12),
 signature bytea not null,
 created timestamptz not null default clock_timestamp(),
 expires timestamptz not null default clock_timestamp()+interval '24 hours',
 consumed uuid, cancelled timestamptz
);
create index family_pass_owner on beacon_pilot.family_passes(owner_id,created);
alter table beacon_pilot.family_passes enable row level security;
revoke all on beacon_pilot.family_passes from public,anon,authenticated;

-- Never revive a pending grant if a removed pet ID later reappears.
create function beacon_pilot.retire_passes() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update beacon_pilot.family_passes f set cancelled=clock_timestamp()
 where f.owner_id=old.owner_id and f.cancelled is null and f.consumed is null
 and f.expires>clock_timestamp() and (tg_op='DELETE' or exists(
   select 1 from unnest(f.pets) p where not exists(
   select 1 from jsonb_array_elements(new.pets) t where t->>'id'=p::text)));
 return null;
end $$;
revoke all on function beacon_pilot.retire_passes() from public,anon,authenticated;
create trigger retire_family_passes after update of pets or delete on public.pet_care
 for each row execute function beacon_pilot.retire_passes();

create function beacon_pilot.family_entry(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); mail text:=beacon_pilot.email(); host uuid; f beacon_pilot.family_passes;
 roster jsonb; pending jsonb; picked uuid[]; snapshot jsonb; token text; sig bytea;
 nick text; links uuid[]; joined uuid; book jsonb;
begin
 perform set_config('response.headers','[{"Cache-Control":"private, no-store"}]',true);
 if mail is null or me is null or op is null or args is null or not exists(
   select from auth.sessions s where s.user_id=me and s.id=(auth.jwt()->>'session_id')::uuid
    and (s.not_after is null or s.not_after>clock_timestamp())) then return null; end if;
 if op not in ('issue','claim','cancel_pass') then
   roster:=beacon_pilot.household(op,args);
   if roster is null or op not in ('house','manage') then return roster; end if;
   -- New links use the verified email internally for stale-session checks only.
   select coalesce(jsonb_agg(case when exists(
     select from beacon_pilot.family_passes a join beacon_pilot.household_invites i on i.id=a.consumed
     where a.owner_id=me and (i.id=(m->>'id')::uuid or (m->>'id')::uuid=any(i.links)))
     then m-'email' else m end order by n),'[]') into pending
     from jsonb_array_elements(roster->'members') with ordinality t(m,n);
   roster:=jsonb_set(roster,'{members}',pending);
   if op='manage' then return roster; end if;
   select coalesce(jsonb_agg(jsonb_build_object('id',id,'label',nickname,'expires',expires,
     'pets',pets) order by created),'[]') into pending from beacon_pilot.family_passes
     where owner_id=me and consumed is null and cancelled is null and expires>clock_timestamp();
   return roster||jsonb_build_object('passes',pending);
 end if;
 if op='issue' then host:=me;
 elsif op='cancel_pass' then
   select owner_id into host from beacon_pilot.family_passes where owner_id=me and id=(args->>'id')::uuid;
 else
   token:=args->>'token';
   if args->'agree' is distinct from 'true'::jsonb or token is null or token !~ '^[0-9a-f]{64}$' then return null; end if;
   select owner_id into host from beacon_pilot.family_passes where digest=sha256(convert_to(token,'UTF8'));
   if host=me then return null; end if;
 end if;
 if host is null then return null; end if;
 -- Same lock order for claims, cancellation, edits and legacy membership changes.
 select pets into book from public.pet_care where owner_id=host for update;
 if op='cancel_pass' then
   select * into f from beacon_pilot.family_passes where owner_id=me and id=(args->>'id')::uuid for update;
   if not found or f.cancelled is not null then return null; end if;
   -- A simultaneous redemption that committed first must also lose access.
   if f.consumed is not null then
     if beacon_pilot.household('end',jsonb_build_object('id',f.consumed)) is distinct from 'true'::jsonb
       then return null; end if;
     if exists(select from beacon_pilot.household_invites i join beacon_pilot.family_links l
         on l.id=any(i.links) where i.id=f.consumed and l.ended is null)
     then return null; end if;
   end if;
   update beacon_pilot.family_passes set cancelled=clock_timestamp() where id=f.id;
   return 'true';
 end if;
 if book is null or not exists(select from beacon_pilot.households where owner_id=host)
   or not exists(select from auth.users u where u.id=host and u.deleted_at is null
    and u.email_confirmed_at is not null and u.is_anonymous is false
    and (u.banned_until is null or u.banned_until<=now())) then return null; end if;
 if op='issue' then
   nick:=btrim(args->>'label');
   if args->'agree' is distinct from 'true'::jsonb or jsonb_typeof(args->'pets') is distinct from 'array'
     or jsonb_array_length(args->'pets') not between 1 and 12 or coalesce(length(nick),0) not between 1 and 30
     or nick ~ '[[:cntrl:]]' or (select count(*) from beacon_pilot.family_passes
       where owner_id=me and created>now()-interval '1 day')>=20
     or exists(select from beacon_pilot.family_passes where owner_id=me and lower(nickname)=lower(nick)
       and consumed is null and cancelled is null and expires>clock_timestamp()) then return null; end if;
   select array_agg((p->>'id')::uuid order by n) into picked from jsonb_array_elements(args->'pets') with ordinality a(p,n);
 else
   select * into f from beacon_pilot.family_passes where digest=sha256(convert_to(token,'UTF8')) for update;
   if not found or f.consumed is not null or f.cancelled is not null or f.expires<=clock_timestamp() then return null; end if;
   picked:=f.pets; nick:=f.nickname;
 end if;
 if cardinality(picked)<>(select count(distinct x) from unnest(picked) x) then return null; end if;
 select jsonb_agg(jsonb_build_object('id',p->>'id','name',p->>'name','species',p->>'species') order by n)
 into snapshot from unnest(picked) with ordinality a(id,n)
 join jsonb_array_elements(book) p on p->>'id'=a.id::text;
 if snapshot is null or jsonb_array_length(snapshot)<>cardinality(picked)
   or exists(select from beacon_pilot.family_links where owner_id=host and ended is null
     and (accepted is not null or expires>now()) and (lower(label)=lower(nick)
     or (op='claim' and (member_id=me or recipient=mail))))
   or exists(select from beacon_pilot.family_links where owner_id=host and pet_id=any(picked)
     and ended is null and (accepted is not null or expires>now()) group by pet_id having count(*)>=8)
   then return null; end if;
 sig:=sha256(convert_to(snapshot::text,'UTF8'));
 if op='issue' then
   if snapshot is distinct from args->'pets' then return null; end if;
   -- Two cryptographically random UUIDv4 values, 244 random bits. Return only on creation.
   token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
   insert into beacon_pilot.family_passes(owner_id,digest,nickname,pets,signature)
    values(me,sha256(convert_to(token,'UTF8')),nick,picked,sig);
   return to_jsonb(token);
 end if;
 if sig<>f.signature then return null; end if;
 joined:=gen_random_uuid();
 update beacon_pilot.family_passes set consumed=joined where id=f.id and consumed is null
   and cancelled is null and expires>clock_timestamp();
 if not found then return null; end if;
 with added as (
   insert into beacon_pilot.family_links(owner_id,pet_id,recipient,label,member_id,accepted)
    select host,x,mail,nick,me,clock_timestamp() from unnest(picked) x returning id
 ) select array_agg(id) into links from added;
 insert into beacon_pilot.household_invites(id,owner_id,links) values(joined,host,links);
 return to_jsonb(joined);
exception when invalid_text_representation then return null;
end $$;
create or replace function public.pet_family(op text,args jsonb) returns jsonb language sql security invoker set search_path=''
as $$ select beacon_pilot.family_entry(op,args) $$;
revoke all on function beacon_pilot.household(text,jsonb),beacon_pilot.family_entry(text,jsonb),public.pet_family(text,jsonb) from public,anon,authenticated;
grant execute on function beacon_pilot.family_entry(text,jsonb),public.pet_family(text,jsonb) to authenticated;
commit;
