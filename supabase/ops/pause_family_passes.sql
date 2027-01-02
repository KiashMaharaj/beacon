-- Emergency suspension after family_passes.sql. Keep accepted memberships, address
-- masking, legacy invitations, cancellation, member removal and leave available.
begin;
revoke execute on function beacon_pilot.family_entry(text,jsonb) from public,anon,authenticated;
create or replace function public.pet_family(op text,args jsonb) returns jsonb
language sql security definer set search_path='' as $$
 select case when op not in ('issue','claim') then beacon_pilot.family_entry(op,args) end
$$;
revoke all on function public.pet_family(text,jsonb) from public,anon;
grant execute on function public.pet_family(text,jsonb) to authenticated;
commit;
