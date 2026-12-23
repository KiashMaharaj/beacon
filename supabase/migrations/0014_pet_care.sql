-- Private household records. Public missing reports remain independent.
create table public.pet_care (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null default 1 check (revision > 0),
  pets jsonb not null default '[]' check (jsonb_typeof(pets) = 'array' and octet_length(pets::text) <= 3000000)
);
alter table public.pet_care enable row level security;
revoke all on public.pet_care from public, anon, authenticated;
grant select, insert, update, delete on public.pet_care to authenticated;
create policy "Only the owner can manage pet care" on public.pet_care
  for all to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
