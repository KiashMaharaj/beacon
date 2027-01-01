-- Apply immediately after report_previews.sql, before enabling the UI.
begin;
-- Keep the original projection available only inside definer functions, including
-- the owner's consent review. A busy public link must not block withdrawal.
revoke all on function public.read_report_preview(uuid) from public,anon,authenticated,service_role;
create table beacon_pilot.preview_budget (
 slot smallint primary key check(slot between 0 and 127),
 minute timestamptz not null,
 hits integer not null check(hits between 1 and 60)
);
alter table beacon_pilot.preview_budget enable row level security;
revoke all on beacon_pilot.preview_budget from public,anon,authenticated,service_role;

-- Fixed-size shared counters. No IP, cookies, forwarded headers or arbitrary keys.
-- Charge before lookup for every UUID including misses. Never throw on exhaustion,
-- since PostgREST must commit successful increments and deliver a generic 429.
create function public.guest_report_preview(target uuid) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare
 window_start timestamptz := date_trunc('minute',clock_timestamp());
 bucket smallint := hashtext(target::text) & 127;
begin
 perform set_config('response.headers','[{"Cache-Control":"private, no-store"}]',true);
 if target is null then return null; end if;
 insert into beacon_pilot.preview_budget as b values(bucket,window_start,1)
 on conflict(slot) do update set
   hits=case when b.minute<excluded.minute then 1 else b.hits+1 end,
   minute=greatest(b.minute,excluded.minute)
 where b.minute<excluded.minute or b.hits<60;
 if not found then
   perform set_config('response.status','429',true);
   perform set_config('response.headers','[{"Cache-Control":"private, no-store"},{"Retry-After":"60"}]',true);
   return null;
 end if;
 return public.read_report_preview(target);
end $$;
revoke all on function public.guest_report_preview(uuid) from public,anon,authenticated,service_role;
grant execute on function public.guest_report_preview(uuid) to anon,authenticated;
commit;
