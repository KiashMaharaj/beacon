-- Apply once after provider_connections.sql, inside a transaction.
create table beacon_pilot.portraits (
 id uuid primary key default gen_random_uuid(),
 account uuid not null references auth.users on delete cascade,
 saved timestamptz not null default now(),
 pixels bytea not null check(octet_length(pixels)=49152),
 detached timestamptz
);
create unique index active_portrait on beacon_pilot.portraits(account) where detached is null;
create index portrait_limits on beacon_pilot.portraits(account,saved);
create table beacon_pilot.plans (
 account uuid primary key references auth.users on delete cascade,
 admin_at_setup boolean not null,
 started timestamptz not null default now(),
 preference text not null default 'undecided' check(preference in ('undecided','decline','starter','pro')),
 listing text
);
alter table beacon_pilot.portraits enable row level security;
alter table beacon_pilot.plans enable row level security;
revoke all on beacon_pilot.portraits,beacon_pilot.plans from public,anon,authenticated;

create function beacon_pilot.trial_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 if tg_table_name='provider_profiles' then
  insert into beacon_pilot.plans(account,admin_at_setup)
   values(new.account,(case when tg_op='INSERT' then new.role else old.role end) in ('Owner','Manager'))
   on conflict do nothing;
  return new;
 end if;
 actor:=new.provider_id;
 if tg_table_name='pet_links' then
  if new.last_sent is not distinct from old.last_sent then return new; end if;
 end if;
 if exists(select from public.provider_profiles where account=actor) then
  insert into beacon_pilot.plans(account,admin_at_setup) select actor,role in ('Owner','Manager') from public.provider_profiles where account=actor on conflict do nothing;
 end if;
 if not exists(select from beacon_pilot.plans where account=actor and started+interval '2160 hours'>now()) then
  raise exception 'New invitations and service reminders require an active trial';
 end if;
 return new;
end$$;
revoke all on function beacon_pilot.trial_guard() from public,anon,authenticated;
create trigger founding_setup after insert or update of role on public.provider_profiles for each row execute function beacon_pilot.trial_guard();
create trigger founding_invite before insert on public.care_requests for each row execute function beacon_pilot.trial_guard();
create trigger founding_reminder before update of last_sent on beacon_pilot.pet_links for each row execute function beacon_pilot.trial_guard();

create function beacon_pilot.account_setting(op text, val text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid();
 job text;
 plan beacon_pilot.plans%rowtype;
 data bytea;
begin
 if beacon_pilot.email() is null then raise exception 'Confirmed account required'; end if;
 if op in ('portrait','save','detach') then
  if op<>'portrait' then
   perform pg_advisory_xact_lock(hashtextextended(me::text,71));
   if op='save' then
    if val is null or length(val)<>65536 or val !~ '^[A-Za-z0-9+/]+$' then raise exception 'Invalid pixels'; end if;
    data:=decode(val,'base64');
    if (select count(*) from beacon_pilot.portraits where account=me and saved>now()-interval '24 hours')>=5 then raise exception 'Daily photo limit'; end if;
   end if;
   update beacon_pilot.portraits set detached=now() where account=me and detached is null;
   if op='save' then insert into beacon_pilot.portraits(account,pixels) values(me,data); end if;
  end if;
  return jsonb_build_object('pixels',(select replace(encode(pixels,'base64'),chr(10),'') from beacon_pilot.portraits where account=me and detached is null));
 end if;
 select role into job from public.provider_profiles where account=me for share;
 if not found or op is null or op not in ('plan','preference','listing') then raise exception 'Workspace required'; end if;
 insert into beacon_pilot.plans(account,admin_at_setup) values(me,job in ('Owner','Manager')) on conflict do nothing;
 if not (select admin_at_setup from beacon_pilot.plans where account=me) then job:='Authorised staff'; end if;
 if op<>'plan' and job not in ('Owner','Manager') then raise exception 'Workspace administrator required'; end if;
 if op='preference' then
  update beacon_pilot.plans set preference=val where account=me;
 elsif op='listing' then
  if val is not null and (length(val)>360 or val !~ '^https://www[.]google[.]com/maps([?]cid=[1-9][0-9]{0,19}|/place/[A-Za-z0-9_+~-]+(/[0-9A-Za-z_@!,+~.:-]+)*/?)$' or val like '%..%' or val like '%/./%') then raise exception 'Unsupported listing'; end if;
  update beacon_pilot.plans set listing=val where account=me;
 end if;
 select * into plan from beacon_pilot.plans where account=me;
 return jsonb_build_object('ends',plan.started+interval '2160 hours','active',plan.started+interval '2160 hours'>now(),
  'manage',job in ('Owner','Manager'),'listing',plan.listing,'preference',plan.preference);
end$$;
create function public.account_setting(op text,val text)
returns jsonb language sql security invoker set search_path='' as $$
 select beacon_pilot.account_setting(op,val)
$$;
revoke all on function public.account_setting(text,text),beacon_pilot.account_setting(text,text) from public,anon;
grant execute on function public.account_setting(text,text),beacon_pilot.account_setting(text,text) to authenticated;
