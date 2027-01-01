-- After provider_workspace. No backfill. Invites are private, account-bound and valid for 7 days.
begin;
create table beacon_pilot.family_links(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users on delete cascade,
 pet_id uuid not null,
 stamp uuid not null default gen_random_uuid(),
 recipient text not null,
 label text not null,
 created timestamptz not null default now(),
 expires timestamptz not null default now()+interval '7 days',
 member_id uuid references auth.users on delete cascade,
 accepted timestamptz,
 ended timestamptz
);
create index family_owner on beacon_pilot.family_links(owner_id,pet_id,created desc);
create index family_member on beacon_pilot.family_links(member_id) where ended is null;
create table beacon_pilot.family_log(
 owner_id uuid not null references auth.users on delete cascade,
 pet_id uuid not null, entry text not null, revision integer not null,
 actor uuid not null, recorded timestamptz not null default clock_timestamp(),
 primary key(owner_id,pet_id,entry,revision)
);
alter table beacon_pilot.family_log enable row level security;
alter table beacon_pilot.family_links enable row level security;
revoke all on beacon_pilot.family_links,beacon_pilot.family_log from public,anon,authenticated;

-- No client-supplied attribution. Compare canonical treatment fields only.
create function beacon_pilot.family_changes() returns trigger
language plpgsql security definer set search_path='' as $$
declare target uuid; before_pet jsonb; after_pet jsonb;
begin
 for target in select distinct pet_id from beacon_pilot.family_links where owner_id=old.owner_id and ended is null loop
   if tg_op='UPDATE' then
     if new.revision<>old.revision+1 or new.owner_id<>old.owner_id then raise exception 'Reload care'; end if;
     select x into strict before_pet from jsonb_array_elements(old.pets) x where x->>'id'=target::text;
     select x into after_pet from jsonb_array_elements(new.pets) x where x->>'id'=target::text;
   end if;
   if after_pet is null then
     update beacon_pilot.family_links set ended=clock_timestamp() where owner_id=old.owner_id and pet_id=target and ended is null;
   elsif before_pet is distinct from after_pet then
     if (select count(*) from jsonb_array_elements(new.pets) x where x->>'id'=target::text)<>1
       or exists(select 1 from jsonb_array_elements(after_pet->'events') x group by x->>'id' having count(*)>1)
       then raise exception 'Ambiguous care record'; end if;
     -- Invalidate stale actions without exposing the account revision to caregivers.
     update beacon_pilot.family_links set stamp=gen_random_uuid()
       where owner_id=old.owner_id and pet_id=target and ended is null and accepted is not null;
     insert into beacon_pilot.family_log(owner_id,pet_id,entry,revision,actor)
     select old.owner_id,target,n->>'id',new.revision,auth.uid()
     from jsonb_array_elements(after_pet->'events') n
     left join jsonb_array_elements(before_pet->'events') b on b->>'id'=n->>'id'
     where n ? 'treatment' and (n->'done',n->'date',n->'treatment',n->'time')
       is distinct from (b->'done',b->'date',b->'treatment',b->'time');
   end if;
 end loop;
 return null;
end $$;
revoke all on function beacon_pilot.family_changes() from public,anon,authenticated;
create trigger family_changes after update or delete on public.pet_care for each row execute function beacon_pilot.family_changes();

create function beacon_pilot.family(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); mail text:=beacon_pilot.email(); who uuid;
 link beacon_pilot.family_links; pet uuid; profile jsonb; pos integer; rev integer;
 idx integer; item jsonb; given date; target text; nickname text; result jsonb;
begin
 if mail is null or not exists(select from auth.sessions s where s.user_id=me and s.id=(auth.jwt()->>'session_id')::uuid
   and (s.not_after is null or s.not_after>clock_timestamp())) then return null; end if;
 if op='list' then
   select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'name',p->>'name','species',p->>'species',
     'last',(select max(t->>'done') from jsonb_array_elements(p->'events') t where t ? 'treatment'),'next',(select min(t->>'date') from jsonb_array_elements(p->'events') t where t ? 'treatment' and t->>'done' is null)) order by l.created),'[]')
   into result from beacon_pilot.family_links l join public.pet_care c on c.owner_id=l.owner_id
   join auth.users u on u.id=l.owner_id cross join lateral jsonb_array_elements(c.pets) p
   where l.member_id=me and l.recipient=mail and l.ended is null and l.accepted is not null and p->>'id'=l.pet_id::text
     and u.deleted_at is null and u.email_confirmed_at is not null and u.is_anonymous is false and (u.banned_until is null or u.banned_until<=now());
   return result;
 end if;
 if op in ('manage','invite') then
   who:=me; pet:=(args->>'pet')::uuid;
 else
   select * into link from beacon_pilot.family_links l where l.id=(args->>'id')::uuid and l.ended is null
     and ((l.recipient=mail and (l.member_id is null or l.member_id=me)) or (op='revoke' and l.owner_id=me));
   if not found then return null; end if;
   if op in ('view','given') and link.member_id is distinct from me then return null; end if;
   if op in ('preview','accept') and (link.member_id is not null or link.expires<=clock_timestamp()) then return null; end if;
   who:=link.owner_id; pet:=link.pet_id;
   if (op='revoke' and who=me) or (op='leave' and link.member_id=me) then
     update beacon_pilot.family_links set ended=clock_timestamp() where id=link.id and ended is null;
     return to_jsonb(found);
   end if;
   if not exists(select from auth.users where id=who and deleted_at is null and email_confirmed_at is not null
     and is_anonymous is false and (banned_until is null or banned_until<=now())) then return null; end if;
 end if;
 -- Lock book first, then membership, also serializing against profile removal.
 if op in ('invite','accept','given') then
   perform 1 from public.pet_care where owner_id=who for update;
 end if;
 if link.id is not null then
   select * into link from beacon_pilot.family_links where id=link.id and ended is null and recipient=mail for update;
   if not found then return null; end if;
 end if;
 select p,(n-1)::int,c.revision into strict profile,pos,rev from public.pet_care c
 cross join lateral jsonb_array_elements(c.pets) with ordinality x(p,n)
 where c.owner_id=who and p->>'id'=pet::text;
 if op='invite' then
   target:=lower(btrim(args->>'email')); nickname:=btrim(args->>'label');
   if args->'agree' is distinct from 'true'::jsonb or coalesce(length(nickname),0) not between 1 and 30
     or coalesce(length(target),0) not between 5 and 254 or target !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
     or target=mail or (select count(*) from beacon_pilot.family_links where owner_id=me and created>now()-interval '1 day')>=20
     or (select count(*) from beacon_pilot.family_links where owner_id=me and pet_id=pet and ended is null and (accepted is not null or expires>now()))>=8
     or exists(select from beacon_pilot.family_links where owner_id=me and pet_id=pet and ended is null
       and (accepted is not null or expires>now()) and (recipient=target or lower(label)=lower(nickname)))
     then return null; end if;
   insert into beacon_pilot.family_links(owner_id,pet_id,recipient,label) values(me,pet,target,nickname) returning id into link.id;
   return to_jsonb(link.id);
 elsif op in ('preview','accept') then
   if link.member_id is not null or link.expires<=clock_timestamp() or who=me then return null; end if;
   if op='preview' then return jsonb_build_object('name',profile->>'name','species',profile->>'species','label',link.label,'expires',link.expires); end if;
   if args->'agree' is distinct from 'true'::jsonb or profile->>'name' is distinct from args->>'name'
     or profile->>'species' is distinct from args->>'species' then return null; end if;
   update beacon_pilot.family_links set member_id=me,accepted=clock_timestamp() where id=link.id;
   return to_jsonb(link.id);
 elsif op='manage' or (op='view' and link.member_id=me and link.accepted is not null) then
   select jsonb_build_object('name',profile->>'name','species',profile->>'species','revision',link.stamp,
    'members',case when op='manage' then (select coalesce(jsonb_agg(jsonb_build_object('id',id,'label',label,'email',recipient,
      'accepted',accepted,'expires',expires) order by created),'[]') from beacon_pilot.family_links
      where owner_id=me and pet_id=pet and ended is null and (accepted is not null or expires>now())) else '[]'::jsonb end,
    'events',(select coalesce(jsonb_agg(jsonb_build_object('id',t->>'id','category',t#>>'{treatment,category}',
      'product',t#>>'{treatment,product}','date',t->>'date','time',t->>'time','done',t->>'done','at',audit.recorded,
      'by',case when audit.actor=me then 'You' when audit.actor=who then 'Owner'
        when op='manage' then (select label from beacon_pilot.family_links where owner_id=who and pet_id=pet
          and member_id=audit.actor and accepted<=audit.recorded order by accepted desc limit 1)
        when audit.actor is not null then 'Caregiver' end) order by t->>'date'),'[]')
      from jsonb_array_elements(profile->'events') t left join lateral (select actor,recorded from beacon_pilot.family_log
        where owner_id=who and pet_id=pet and entry=t->>'id' order by revision desc limit 1) audit on true
      where jsonb_typeof(t->'treatment')='object')) into result;
   return result;
 elsif op='given' and link.member_id=me and link.accepted is not null then
   if args->'agree' is distinct from 'true'::jsonb or args->>'revision' is distinct from link.stamp::text then return null; end if;
   given:=(args->>'date')::date;
   if given is null or not isfinite(given) or given::text<>args->>'date' or given>(now() at time zone 'Africa/Johannesburg')::date then return null; end if;
   select t,(n-1)::int into strict item,idx from jsonb_array_elements(profile->'events') with ordinality x(t,n)
     where t->>'id'=args->>'entry';
   if item ? 'done' or jsonb_typeof(item->'treatment') is distinct from 'object'
     or exists(select from jsonb_array_elements(profile->'events') t where
       (t->>'id'=item#>>'{treatment,previous}' and t->>'done'>=given::text)
       or ((t->'treatment')-'previous'=(item->'treatment')-'previous' and t->>'done'=given::text))
     then return null; end if;
   update public.pet_care set pets=jsonb_set(pets,array[pos::text,'events',idx::text],
     (item-'time')||jsonb_build_object('done',given,'date',given)),revision=revision+1 where owner_id=who and revision=rev;
   return to_jsonb(found);
 end if;
 return null;
exception when no_data_found or too_many_rows or invalid_text_representation or invalid_datetime_format or datetime_field_overflow then return null;
end $$;
create function public.pet_family(op text,args jsonb) returns jsonb language sql security invoker set search_path=''
as $$ select beacon_pilot.family(op,args) $$;
revoke all on function beacon_pilot.family(text,jsonb),public.pet_family(text,jsonb) from public,anon,authenticated;
grant execute on function beacon_pilot.family(text,jsonb),public.pet_family(text,jsonb) to authenticated;
commit;
