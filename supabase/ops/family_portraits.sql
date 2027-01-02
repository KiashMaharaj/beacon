-- After household.sql and account_settings.sql. No storage policy or profile changes.
begin;
create table beacon_pilot.family_portrait_choices (
 household uuid not null references beacon_pilot.households(owner_id) on delete cascade,
 account uuid not null references auth.users(id) on delete cascade,
 membership uuid references beacon_pilot.household_invites(id) on delete cascade,
 portrait uuid not null references beacon_pilot.portraits(id) on delete cascade,
 changed_at timestamptz not null default now(),
 enabled boolean not null,
 primary key(household,account),
 check ((household=account)=(membership is null))
);
alter table beacon_pilot.family_portrait_choices enable row level security;
revoke all on beacon_pilot.family_portrait_choices from public,anon,authenticated;

-- A caller can name their own household (no id) or their own accepted invitation only.
create function beacon_pilot.family_portraits(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); mail text:=beacon_pilot.email(); host uuid;
 invite uuid:=(args->>'id')::uuid; photo uuid; sharing boolean; faces jsonb;
 skip int:=coalesce((args->>'offset')::int,0);
begin
 perform set_config('response.headers','[{"Cache-Control":"private, no-store"}]',true);
 if mail is null or op is null or op not in ('read','share','stop') or skip<0 or
   not exists(select from auth.sessions s where s.user_id=me and s.id=(auth.jwt()->>'session_id')::uuid
    and (s.not_after is null or s.not_after>clock_timestamp())) then return null; end if;
 if invite is null then
   select owner_id into host from beacon_pilot.households where owner_id=me;
 else
   select i.owner_id into host from beacon_pilot.household_invites i
   join beacon_pilot.family_links l on l.owner_id=i.owner_id and l.id=any(i.links)
   join auth.users u on u.id=i.owner_id
   where i.id=invite and l.ended is null and l.accepted is not null and l.member_id=me and l.recipient=mail
    and u.deleted_at is null and u.email_confirmed_at is not null and u.is_anonymous is false
    and (u.banned_until is null or u.banned_until<=now());
 end if;
 if host is null then return null; end if;
 if op<>'read' then perform pg_advisory_xact_lock(hashtextextended(me::text,71)); end if;
 select id into photo from beacon_pilot.portraits where account=me and detached is null;
 if op='share' then
   if photo is null or photo is distinct from (args->>'version')::uuid or
      args->'agree' is distinct from 'true'::jsonb then return null; end if;
   insert into beacon_pilot.family_portrait_choices(household,account,membership,portrait,enabled)
    values(host,me,invite,photo,true) on conflict(household,account) do update
    set membership=excluded.membership,portrait=excluded.portrait,enabled=true,changed_at=now();
 elsif op='stop' then
   update beacon_pilot.family_portrait_choices set enabled=false,changed_at=now()
    where household=host and account=me and membership is not distinct from invite;
 end if;
 select exists(select from beacon_pilot.family_portrait_choices c where c.household=host and c.account=me
   and c.membership is not distinct from invite and c.portrait=photo and c.enabled) into sharing;
 -- Owners already know invitation IDs. Caregivers receive only anonymous thumbnails, never peer IDs.
 select coalesce(jsonb_agg(jsonb_build_object('slot',slot,'pixels',replace(encode(pixels,'base64'),chr(10),''))),'[]')
 into faces from (
   select case when c.account=host then 'owner' when me=host then c.membership::text else 'peer' end as slot,p.pixels
   from beacon_pilot.family_portrait_choices c
   join beacon_pilot.portraits p on p.id=c.portrait and p.account=c.account and p.detached is null
   join auth.users u on u.id=c.account
   where c.household=host and c.enabled and c.account<>me
    and u.deleted_at is null and u.email_confirmed_at is not null and u.is_anonymous is false
    and (u.banned_until is null or u.banned_until<=now())
    and (c.account=host or exists(select from beacon_pilot.household_invites i
     join beacon_pilot.family_links l on l.owner_id=i.owner_id and l.id=any(i.links)
     where i.id=c.membership and i.owner_id=host and l.member_id=c.account
      and l.recipient=lower(btrim(u.email)) and l.accepted is not null and l.ended is null))
   order by c.account=host desc,c.membership limit 8 offset skip
 ) visible;
 return jsonb_build_object('version',photo,'sharing',sharing,'faces',faces);
exception when invalid_text_representation or numeric_value_out_of_range then return null;
end $$;
create function public.family_portraits(op text,args jsonb) returns jsonb language sql security invoker set search_path=''
as $$ select beacon_pilot.family_portraits(op,args) $$;
revoke all on function beacon_pilot.family_portraits(text,jsonb),public.family_portraits(text,jsonb) from public,anon,authenticated;
grant execute on function beacon_pilot.family_portraits(text,jsonb),public.family_portraits(text,jsonb) to authenticated;
commit;
