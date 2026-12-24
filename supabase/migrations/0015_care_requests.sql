-- A snapshot, never a grant on pet_care. Only the two parties can see the request.
create table public.care_requests (
 id uuid primary key default gen_random_uuid(),
 provider_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 provider_email text not null default lower(auth.jwt()->>'email') check(length(provider_email)>0),
 owner_email text not null check(owner_email=lower(trim(owner_email)) and length(owner_email) between 3 and 254 and owner_email<>provider_email),
 owner_id uuid references auth.users(id) on delete cascade,
 business text not null check(length(trim(business)) between 1 and 90),
 service text not null check(service in ('Clinic','Grooming','Boarding','Insurance')),
 items text[] not null check(cardinality(items) between 1 and 8 and octet_length(items::text)<=900),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '7 days',
 stage text not null default 'Requested' check(stage in ('Requested','Submitted','Needs information','Reviewed')),
 packet jsonb check(jsonb_typeof(packet)='object' and octet_length(packet::text)<=1650000),
 feedback text not null default '' check(length(feedback)<=240),
 submitted_at timestamptz,
 reviewed_at timestamptz,
 revisions integer not null default 0,
 check((stage='Requested' and owner_id is null and packet is null) or
       (stage<>'Requested' and owner_id is not null and owner_id<>provider_id and packet is not null))
);
create index care_requests_provider on public.care_requests(provider_id,created_at desc);
create index care_requests_owner on public.care_requests(owner_id);
create index care_requests_pending on public.care_requests(owner_email) where owner_id is null;
alter table public.care_requests enable row level security;
revoke all on public.care_requests from public,anon,authenticated;
grant select,delete,insert(business,owner_email,service,items),update(stage,packet,feedback) on public.care_requests to authenticated;
create policy request_create on public.care_requests for insert to authenticated
 with check(provider_id=(select auth.uid()) and provider_email=lower((select auth.jwt())->>'email'));
create policy request_parties on public.care_requests for select to authenticated using (
 (provider_id=(select auth.uid()) and expires_at>now()) or owner_id=(select auth.uid()) or
 (owner_id is null and owner_email=lower((select auth.jwt())->>'email') and expires_at>now())
);
create policy request_edit on public.care_requests for update to authenticated using (
 expires_at>now() and (provider_id=(select auth.uid()) or owner_id=(select auth.uid()) or
 (owner_id is null and owner_email=lower((select auth.jwt())->>'email')))
) with check(expires_at>now() and (provider_id=(select auth.uid()) or owner_id=(select auth.uid())));
create policy request_remove on public.care_requests for delete to authenticated using (
 owner_id=(select auth.uid()) or (owner_id is null and
 (owner_email=lower((select auth.jwt())->>'email') or provider_id=(select auth.uid())))
);
create function public.check_care_request_change() returns trigger
 language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='INSERT' then
   if (select count(*) from public.care_requests where provider_id=auth.uid() and created_at>now()-interval '1 day')>=50 then
     raise exception 'Pilot limit reached';
   end if;
   return new;
 end if;
 if auth.uid()=old.provider_id then
   if old.stage<>'Submitted' or new.stage not in ('Reviewed','Needs information')
    or new.packet is distinct from old.packet or
    (new.stage='Needs information' and length(trim(new.feedback))=0)
    then raise exception 'Invalid review'; end if;
   new.reviewed_at=now();
 else
   if old.stage not in ('Requested','Needs information') or new.stage<>'Submitted' or
    new.feedback is distinct from old.feedback then raise exception 'Invalid submission'; end if;
   new.owner_id=auth.uid();
   new.submitted_at=now();
   new.reviewed_at=null;
   new.revisions=old.revisions+1;
   new.feedback='';
 end if;
 return new;
end; $$;
revoke all on function public.check_care_request_change() from public,anon,authenticated;
create trigger validate_care_request before insert or update on public.care_requests
 for each row execute function public.check_care_request_change();
