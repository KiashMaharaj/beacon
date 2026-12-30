-- After insights. No seed data, grants of roles, mail, or changes to customer records.
begin;
create table beacon_pilot.community_events(
 id uuid primary key default gen_random_uuid(), author uuid not null, title text not null,
 venue text not null, starts timestamptz not null, submitted timestamptz not null default now(),
 state text not null default 'Pending' check(state in ('Pending','Approved','Declined','Cancelled'))
);
alter table beacon_pilot.community_events enable row level security;
revoke all on beacon_pilot.community_events from public,anon,authenticated;
create index event_upcoming on beacon_pilot.community_events(state,starts,id);
create index event_author on beacon_pilot.community_events(author,submitted desc);
create function beacon_pilot.events(op text, args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); mail text:=beacon_pilot.email(); ref uuid; result jsonb;
 t text:=trim(args->>'title'); v text:=trim(args->>'venue'); d timestamptz; pg int;
begin
 if me is null or mail is null or args is null or octet_length(args::text)>1024 or op is null then return null; end if;
 if op not in ('mine','list','submit','withdraw') then
   if auth.jwt()->>'aal' is distinct from 'aal2'
    or not exists(select from auth.sessions s where s.user_id=me and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now()))
    or not exists(select from auth.mfa_factors where user_id=me and status='verified' and factor_type='totp')
    then return null; end if;
   perform 1 from beacon_pilot.insight_access where account=me and is_owner and accepted is not null and revoked is null
     and binding=sha256(convert_to(mail,'UTF8')) for share;
   if not found then return null; end if;
 end if;
 if op in ('list','mine','review','published') then
   if coalesce(args->>'page','0')!~'^[0-9]{1,3}$' then return null; end if;
   pg:=coalesce(args->>'page','0')::int;
   select coalesce(jsonb_agg(x order by x.starts,x.id),'[]') into result from
   (select id,title,venue,starts,state from beacon_pilot.community_events
     where starts>now() and case op
       when 'list' then state='Approved'
       when 'mine' then author=me
       when 'review' then state='Pending' and author<>me
       else state='Approved' end
     order by starts,id limit 11 offset pg*10)x;
   if op in ('review','published') then insert into beacon_pilot.insight_audit values(me,now(),'event_'||op,null); end if;
   return result;
 elsif op='submit' then
   if (args->'consent') is distinct from 'true'::jsonb or t is null or v is null or length(t) not between 4 and 80
     or length(v) not between 5 and 110 or (t||' '||v) ~* '[^[:alnum:] ,&''()–-]|[0-9][ 0-9-]{6}|www|http'
     or coalesce(args->>'start','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$' then return null; end if;
   d:=((args->>'start')||'+02:00')::timestamptz;
   if d<=now() or d>now()+interval '365 days' then return null; end if;
   perform pg_advisory_xact_lock(hashtextextended(me::text,799));
   if (select count(*) from beacon_pilot.community_events where author=me and submitted>now()-interval '24 hours')>=3 then return null; end if;
   insert into beacon_pilot.community_events(author,title,venue,starts) values(me,t,v,d) returning id into ref;
 elsif op in ('withdraw','approve','decline','cancel') then
   update beacon_pilot.community_events set state=case op when 'approve' then 'Approved' when 'decline' then 'Declined' else 'Cancelled' end
    where id=(args->>'id')::uuid and starts>now() and case op
     when 'withdraw' then author=me and state in ('Pending','Approved')
     when 'cancel' then state='Approved'
     else author<>me and state='Pending' end returning id into ref;
 end if;
 if ref is null then return null; end if;
 insert into beacon_pilot.insight_audit values(me,now(),'event_'||op,ref);
 return 'true';
exception when invalid_datetime_format or datetime_field_overflow or invalid_text_representation then return null;
end $$;
create function public.events(op text,args jsonb) returns jsonb language sql security invoker set search_path='' as $$ select beacon_pilot.events(op,args) $$;
revoke all on function public.events(text,jsonb),beacon_pilot.events(text,jsonb) from public,anon;
grant execute on function public.events(text,jsonb),beacon_pilot.events(text,jsonb) to authenticated;
commit;
