-- One non-clinical, date-only proposal per reviewed exchange. No write path
-- into the owner's book for a provider. A decision cannot be replayed.
create table beacon_pilot.followups (
  request_id uuid primary key references public.care_requests(id) on delete cascade,
  place_id text not null check(length(place_id) between 1 and 100),
  proposed date not null,
  decision text check(decision in ('accepted','declined','withdrawn')),
  created_at timestamptz not null default now()
);
alter table beacon_pilot.followups enable row level security;
revoke all on beacon_pilot.followups from public,anon,authenticated;
create index followups_pending on beacon_pilot.followups(proposed,request_id) where decision is null;

create function beacon_pilot.followup(op text, target uuid, proposed_day date, pet_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid();
 today date:=(now() at time zone 'Africa/Johannesburg')::date;
 r public.care_requests%rowtype;
 f beacon_pilot.followups%rowtype;
 place text;
 title text;
 book jsonb;
 pos integer;
 ev jsonb;
begin
 if me is null or beacon_pilot.email() is null then raise exception 'Sign in first'; end if;
 if op='pending' then
   return (select coalesce(jsonb_agg(row_to_json(x)),'[]'::jsonb) from (
     select c.id,c.business,left(c.packet->>'pet',80) as pet,t.proposed
     from public.care_requests c join beacon_pilot.followups t on t.request_id=c.id
     join beacon_pilot.directory d on d.account=c.provider_id and d.place_id=t.place_id and d.approved_name=c.business
     join public.provider_profiles b on b.account=d.account and b.business=d.approved_name
     join public.verified_places v on v.place_id=d.place_id and v.valid_until>now()
     where c.owner_id=me and c.stage='Reviewed' and c.expires_at>now() and t.decision is null and t.proposed>=today
     order by t.proposed,c.id limit 10
   ) x);
 end if;
 select * into r from public.care_requests c where c.id=target and c.stage='Reviewed'
  and c.expires_at>now() and me in (c.owner_id,c.provider_id) and c.service in ('Clinic','Grooming','Boarding')
  for update;
 if not found then raise exception 'Unavailable'; end if;
 select d.place_id into place from beacon_pilot.directory d
 join public.provider_profiles b on b.account=d.account and b.business=d.approved_name
 join public.verified_places v on v.place_id=d.place_id and v.valid_until>now()
 where d.account=r.provider_id and d.approved_name=r.business;
 select * into f from beacon_pilot.followups where request_id=target;
 if place is null or f.place_id is distinct from place and f.request_id is not null then
   if op='read' then return '{}'::jsonb; end if;
   raise exception 'Unavailable';
 end if;
 title:=case r.service when 'Clinic' then 'Clinic follow-up' when 'Grooming' then 'Grooming' else 'Boarding visit' end;
 if op='propose' and me=r.provider_id and proposed_day between today and today+730 and f.request_id is null then
   insert into beacon_pilot.followups(request_id,place_id,proposed) values(target,place,proposed_day) returning * into f;
 elsif op in ('accept','decline','withdraw') and f.request_id is not null and f.decision is null then
   if op='withdraw' and me=r.provider_id then f.decision:='withdrawn';
   elsif op='decline' and me=r.owner_id then f.decision:='declined';
   elsif op='accept' and me=r.owner_id and f.proposed>=today and proposed_day=f.proposed then
     select pets into book from public.pet_care where owner_id=me for update;
     select (i-1)::int into strict pos from jsonb_array_elements(book) with ordinality p(val,i)
      where val->>'id'=pet_id::text and (val->>'name')||' · '||(val->>'species')=r.packet->>'pet'
      and jsonb_typeof(val->'events')='array';
     if exists(select from jsonb_array_elements(book->pos->'events') e
       where e->>'date'=f.proposed::text and e->>'title'=title and e->'provider'->>'id'=place)
       then raise exception 'Already on timeline'; end if;
     ev:=jsonb_build_object('id',gen_random_uuid(),'date',f.proposed,'title',title,'source','','origin','provider',
          'provider',jsonb_build_object('name',r.business,'id',place,'kind',r.service));
     update public.pet_care set pets=jsonb_set(book,array[pos::text,'events'],(book->pos->'events')||jsonb_build_array(ev)),revision=revision+1 where owner_id=me;
     f.decision:='accepted';
   else raise exception 'Unavailable'; end if;
   update beacon_pilot.followups set decision=f.decision where request_id=target;
 elsif op is distinct from 'read' then raise exception 'Unavailable'; end if;
 return jsonb_build_object('place',place,'title',title,'date',f.proposed,'decision',f.decision);
end $$;
revoke all on function beacon_pilot.followup(text,uuid,date,uuid) from public,anon,authenticated;
grant execute on function beacon_pilot.followup(text,uuid,date,uuid) to authenticated;
create function public.care_followup(op text,target uuid default null,proposed_day date default null,pet_id uuid default null)
returns jsonb language sql security invoker set search_path='' as $$
 select beacon_pilot.followup(op,target,proposed_day,pet_id)
$$;
revoke all on function public.care_followup(text,uuid,date,uuid) from public,anon,authenticated;
grant execute on function public.care_followup(text,uuid,date,uuid) to authenticated;

-- Read the existing 0017 ledger without returning email, packet or pet information.
create function beacon_pilot.visit_history(before_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 with visits as (
   select c.id,c.business,c.service,t.offered,t.confirmed,t.cancelled is not null as cancelled
   from public.care_requests c join beacon_pilot.activity t on c.id=t.request_id
   where c.owner_id=(select auth.uid()) and (select beacon_pilot.email()) is not null
    and t.confirmed is not null
 )
 select coalesce(jsonb_agg(row_to_json(x) order by x.confirmed desc,x.id desc),'[]'::jsonb)
 from (select * from visits v where before_id is null or
   (v.confirmed,v.id)<(select confirmed,id from visits where id=before_id)
   order by confirmed desc,id desc limit 11) x
$$;
revoke all on function beacon_pilot.visit_history(uuid) from public,anon,authenticated;
grant execute on function beacon_pilot.visit_history(uuid) to authenticated;
create function public.visit_history(before_id uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$
 select beacon_pilot.visit_history(before_id)
$$;
revoke all on function public.visit_history(uuid) from public,anon,authenticated;
grant execute on function public.visit_history(uuid) to authenticated;
