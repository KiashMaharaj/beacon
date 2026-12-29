-- Optional after account_settings and launch permissions. Apply as one transaction.
-- One explicit, metadata-free 64x64 RGB tile per independently verified business.
create table beacon_pilot.directory_logos (
 account uuid primary key references public.provider_profiles(account) on delete cascade,
 place_id text not null,
 approved_name text not null,
 tile bytea check (octet_length(tile)=12288),
 verified_until timestamptz not null,
 published_at timestamptz not null
);
alter table beacon_pilot.directory_logos enable row level security;
revoke all on beacon_pilot.directory_logos from public,anon,authenticated;
create function public.directory_logos(op text, places text[] default '{}', pixels text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid();
 listing text;
 title text;
 deadline timestamptz;
begin
 if me is null or beacon_pilot.email() is null then raise exception 'Confirmed account required'; end if;
 if op='read' then
   if places is null or cardinality(places)>24 or pg_column_size(places)>8192 then raise exception 'Too many listings'; end if;
   return (select coalesce(jsonb_object_agg(l.place_id,replace(encode(l.tile,'base64'),E'\n','')),'{}'::jsonb)
   from beacon_pilot.directory_logos l
   join beacon_pilot.directory d using(account,place_id,approved_name)
   join public.verified_places v on v.place_id=d.place_id and v.valid_until>now()
   join public.provider_profiles p on p.account=d.account and p.business=d.approved_name
   join beacon_pilot.plans a on a.account=d.account and a.admin_at_setup
   join auth.users u on u.id=d.account and u.email_confirmed_at is not null
     and u.is_anonymous is false and u.deleted_at is null
     and (u.banned_until is null or u.banned_until<=now())
   where l.place_id=any(places) and l.tile is not null
     and p.role in ('Owner','Manager') and l.verified_until=v.valid_until);
 end if;
 if op='withdraw' then
   update beacon_pilot.directory_logos set tile=null where account=me and tile is not null;
   return '{}'::jsonb;
 end if;
 select d.place_id,d.approved_name,v.valid_until into listing,title,deadline from beacon_pilot.directory d
 join public.verified_places v on v.place_id=d.place_id and v.valid_until>now()
 join public.provider_profiles p on p.account=d.account and p.business=d.approved_name
 join beacon_pilot.plans a on a.account=d.account and a.admin_at_setup
 where d.account=me and p.role in ('Owner','Manager') for share of d,v,p,a;
 if op='status' then
   return jsonb_build_object('eligible',listing is not null,'visible',
     exists(select from beacon_pilot.directory_logos where account=me and tile is not null
       and place_id=listing and approved_name=title and verified_until=deadline),
     'published',
     exists(select from beacon_pilot.directory_logos where account=me and tile is not null));
 end if;
 if op is distinct from 'publish' or listing is null or pixels is null or length(pixels)<>16384
    or pixels !~ '^[A-Za-z0-9+/]+$' then raise exception 'Cannot publish'; end if;
 insert into beacon_pilot.directory_logos(account,place_id,approved_name,tile,published_at,verified_until)
 values(me,listing,title,decode(pixels,'base64'),now(),deadline)
 on conflict(account) do update set tile=excluded.tile,place_id=excluded.place_id,
 approved_name=excluded.approved_name,published_at=now(),verified_until=excluded.verified_until
 where beacon_pilot.directory_logos.published_at < now()-interval '1 minute';
 if not found then raise exception 'Wait a minute before publishing again'; end if;
 return '{}'::jsonb;
end $$;
revoke all on function public.directory_logos(text,text[],text) from public,anon,authenticated;
grant execute on function public.directory_logos(text,text[],text) to authenticated;
