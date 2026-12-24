-- One private suggestion per provider. Only the operator can bind a verified place.
create table beacon_pilot.preferences (
 account uuid primary key references auth.users(id) on delete cascade,
 owner_opt boolean not null default false,
 provider_opt boolean not null default false,
 suggestion text check(length(suggestion) between 1 and 100)
);
create table beacon_pilot.directory (
 account uuid primary key references public.provider_profiles(account) on delete cascade,
 place_id text unique not null references public.verified_places(place_id) on delete cascade,
 approved_name text not null
);
create table beacon_pilot.activity (
 request_id uuid primary key references public.care_requests(id) on delete cascade,
 reminded timestamptz,
 offered date,
 confirmed timestamptz,
 cancelled timestamptz,
 check(confirmed is null or offered is not null)
);
alter table beacon_pilot.preferences enable row level security;
alter table beacon_pilot.directory enable row level security;
alter table beacon_pilot.activity enable row level security;
revoke all on beacon_pilot.preferences,beacon_pilot.directory,beacon_pilot.activity from public,anon,authenticated;
create index care_owner_stage on public.care_requests(owner_id,stage,created_at desc);
create index care_pending_provider on public.care_requests(provider_id,stage,expires_at);
-- Restrict privileged work to the private schema. Every action derives its actor.
create function beacon_pilot.network(op text, target uuid, choice text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid();
 r public.care_requests%rowtype;
 a beacon_pilot.activity%rowtype;
 p beacon_pilot.preferences%rowtype;
 eligible boolean;
 today date:=(now() at time zone 'Africa/Johannesburg')::date;
begin
 if me is null or beacon_pilot.email() is null then raise exception 'Confirm your account'; end if;
 if op='inbox' then
   return (select coalesce(jsonb_object_agg(t.request_id,case when t.offered is not null then 'Confirm visit' else 'Reminder' end),'{}')
    from public.care_requests c join beacon_pilot.activity t on t.request_id=c.id
    where c.id=any((string_to_array(left(choice,925),','))[1:25]::uuid[]) and c.expires_at>now()
     and (c.owner_id=me or (c.owner_id is null and c.owner_email=beacon_pilot.email() and exists(select from beacon_pilot.invites i where i.request_id=c.id and i.recipient=me)))
     and ((c.stage in ('Requested','Needs information') and t.reminded is not null)
        or (t.offered is not null and t.confirmed is null and t.cancelled is null)));
 end if;
 if op='directory' then
   return (select coalesce(jsonb_agg(jsonb_build_object('id',d.place_id,'points',coalesce(s.provider_opt,false))),'[]')
    from (select * from beacon_pilot.directory order by place_id limit 2500) d join public.provider_profiles b on b.account=d.account and b.business=d.approved_name
    join public.verified_places v on v.place_id=d.place_id and v.valid_until>now()
    left join beacon_pilot.preferences s on s.account=d.account);
 end if;
 if op in ('owner','provider','suggest','settings') then
   if op in ('provider','suggest') and not exists(select from public.provider_profiles where account=me) then raise exception 'Business required'; end if;
   if op='suggest' then
     insert into beacon_pilot.preferences(account,suggestion) values(me,nullif(trim(choice),''))
       on conflict(account) do update set suggestion=excluded.suggestion;
   elsif op='provider' then
     insert into beacon_pilot.preferences(account,provider_opt) values(me,choice::boolean)
       on conflict(account) do update set provider_opt=excluded.provider_opt;
   elsif op='owner' then
     insert into beacon_pilot.preferences(account,owner_opt) values(me,choice::boolean)
       on conflict(account) do update set owner_opt=excluded.owner_opt;
   end if;
   select * into p from beacon_pilot.preferences where account=me;
   return jsonb_build_object('owner',coalesce(p.owner_opt,false),'provider',coalesce(p.provider_opt,false),
     'suggestion',p.suggestion,'verified',(select d.place_id from beacon_pilot.directory d join public.verified_places v using(place_id)
      join public.provider_profiles b on b.account=d.account and b.business=d.approved_name where d.account=me and v.valid_until>now()),
     'points',(select count(*) from public.care_requests c join beacon_pilot.activity t on c.id=t.request_id
      where c.owner_id=me and t.confirmed is not null and t.cancelled is null));
 end if;
 select * into r from public.care_requests c where c.id=target and
 (c.owner_id=me or (c.expires_at>now() and (c.provider_id=me or
 (c.owner_id is null and c.owner_email=beacon_pilot.email() and exists(select from beacon_pilot.invites i where i.request_id=c.id and i.recipient=me)))))
 for update;
 if not found then raise exception 'Unavailable'; end if;
 select * into a from beacon_pilot.activity where request_id=target;
 eligible:=r.stage='Reviewed' and r.expires_at>now() and r.service<>'Insurance' and exists(
   select from beacon_pilot.directory d join public.verified_places v using(place_id)
   join public.provider_profiles b on b.account=d.account and b.business=d.approved_name
   join beacon_pilot.preferences s on s.account=d.account and s.provider_opt
   where d.account=r.provider_id and d.approved_name=r.business and v.valid_until>now());
 if op='remind' and me=r.provider_id and r.stage in ('Requested','Needs information')
  and (a.reminded is null or a.reminded<=now()-interval '24 hours')
  and exists(select from beacon_pilot.invites i where i.request_id=target and i.recipient is not null) then
   insert into beacon_pilot.activity(request_id,reminded) values(target,now()) on conflict(request_id) do update set reminded=now();
 elsif op='offer' and me=r.provider_id and eligible and a.offered is null then
   insert into beacon_pilot.activity(request_id,offered) values(target,today) on conflict(request_id) do update set offered=today;
 elsif op='confirm' and me=r.owner_id and eligible and a.offered is not null and a.confirmed is null and a.cancelled is null
   and exists(select from beacon_pilot.preferences where account=me and owner_opt) then
   update beacon_pilot.activity set confirmed=now() where request_id=target;
 elsif op='cancel' and a.offered is not null and a.cancelled is null and me in (r.owner_id,r.provider_id) then
   update beacon_pilot.activity set cancelled=now() where request_id=target;
 elsif op is distinct from 'read' then raise exception 'Unavailable'; end if;
 select * into a from beacon_pilot.activity where request_id=target;
 return jsonb_build_object('eligible',eligible,'reminded',a.reminded,'offered',a.offered,'confirmed',a.confirmed,'cancelled',a.cancelled,
  'accepted',exists(select from beacon_pilot.invites i where i.request_id=target and i.recipient is not null));
end $$;
revoke all on function beacon_pilot.network(text,uuid,text) from public,anon,authenticated;
grant execute on function beacon_pilot.network(text,uuid,text) to authenticated;
create function public.care_network(op text, target uuid default null, choice text default null)
returns jsonb language sql security invoker set search_path='' as $$
 select beacon_pilot.network(op,target,choice)
$$;
revoke all on function public.care_network(text,uuid,text) from public,anon,authenticated;
grant execute on function public.care_network(text,uuid,text) to authenticated;
