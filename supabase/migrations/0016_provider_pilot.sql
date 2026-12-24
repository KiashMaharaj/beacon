-- Apply in one transaction. Existing snapshots and visits are unchanged.
create table public.provider_profiles (
  account uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  business text not null check(length(trim(business)) between 1 and 90),
  role text not null check(role in ('Owner','Manager','Authorised staff')),
  sector text not null check(sector in ('Clinic','Grooming','Boarding','Daycare','Shelter','Insurance')),
  town text not null check(length(trim(town)) between 1 and 80)
);
alter table public.provider_profiles enable row level security;
revoke all on public.provider_profiles from public,anon,authenticated;
grant select, insert(business,role,sector,town), update(business,role,sector,town) on public.provider_profiles to authenticated;
create policy profile_self on public.provider_profiles for all to authenticated
 using (account=(select auth.uid())) with check(account=(select auth.uid()));

-- Only operators may attest an exact listing after an independent check.
create table public.verified_places (
  place_id text primary key,
  valid_until timestamptz not null
);
alter table public.verified_places enable row level security;
revoke all on public.verified_places from public,anon,authenticated;
grant select on public.verified_places to authenticated;
create policy valid_listing on public.verified_places for select to authenticated using(valid_until>now());

create schema beacon_pilot;
revoke all on schema beacon_pilot from public,anon,authenticated;
grant usage on schema beacon_pilot to authenticated;
create table beacon_pilot.invites (
  request_id uuid primary key references public.care_requests(id) on delete cascade,
  recipient uuid references auth.users(id) on delete set null,
  accepted_at timestamptz
);
alter table beacon_pilot.invites enable row level security;
revoke all on beacon_pilot.invites from public,anon,authenticated;

-- Don't trust editable metadata or stale JWT emails.
create function beacon_pilot.email() returns text language sql stable security definer set search_path='' as $$
 select lower(email) from auth.users where id=auth.uid() and email_confirmed_at is not null
 and is_anonymous is false and deleted_at is null and (banned_until is null or banned_until<=now())
 and lower(email)=lower(auth.jwt()->>'email')
$$;
create function beacon_pilot.register() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.provider_email is distinct from beacon_pilot.email() or not exists (
   select from public.provider_profiles where account=auth.uid() and business=new.business
 ) then raise exception 'Confirm email and complete setup'; end if;
 insert into beacon_pilot.invites(request_id) values(new.id);
 return new;
end $$;
create trigger register_invite after insert on public.care_requests for each row execute function beacon_pilot.register();

-- A locator is not a credential. Legacy pending requests still require confirmed email.
create function beacon_pilot.allowed(r uuid) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select recipient=auth.uid() and recipient is not null from beacon_pilot.invites where request_id=r),true)
$$;
create policy require_acceptance on public.care_requests as restrictive for all to authenticated
 using (provider_id=auth.uid() or owner_id=auth.uid() or
   (owner_id is null and owner_email=(select beacon_pilot.email()) and beacon_pilot.allowed(id)))
 with check(provider_id=auth.uid() or owner_id=auth.uid());

create function public.accept_record_invite(locator uuid) returns boolean
 language plpgsql security definer set search_path='' as $$
begin
 update beacon_pilot.invites i set recipient=auth.uid(),accepted_at=now()
 from public.care_requests r where i.request_id=locator and r.id=i.request_id
 and i.accepted_at is null and i.recipient is null and r.owner_id is null and r.stage='Requested'
 and r.expires_at>now() and r.provider_id<>auth.uid() and r.owner_email=beacon_pilot.email();
 return found;
end $$;
revoke all on all functions in schema beacon_pilot from public,anon,authenticated;
grant execute on function beacon_pilot.email(),beacon_pilot.allowed(uuid) to authenticated;
revoke all on function public.accept_record_invite(uuid) from public,anon,authenticated;
grant execute on function public.accept_record_invite(uuid) to authenticated;
