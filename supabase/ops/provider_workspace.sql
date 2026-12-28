-- Additive after 0018. No new customer storage. Caller RLS applies throughout.
-- Require a confirmed, active account for every path, including direct REST.
-- Existing party, invitation, scope and expiry policies must also pass.
create policy current_request_account on public.care_requests as restrictive for all to authenticated
 using ((select beacon_pilot.email()) is not null)
 with check ((select beacon_pilot.email()) is not null);
create policy current_care_account on public.pet_care as restrictive for all to authenticated
 using ((select beacon_pilot.email()) is not null)
 with check ((select beacon_pilot.email()) is not null);
create policy current_provider_account on public.provider_profiles as restrictive for all to authenticated
 using ((select beacon_pilot.email()) is not null)
 with check ((select beacon_pilot.email()) is not null);

create function public.provider_workspace(section text default 'Overview', term text default '',
  status_filter text default 'All', page_number integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $$
 with live as materialized (
   select r.id,r.service,r.owner_email,r.owner_id,r.stage,r.revisions,r.expires_at,r.created_at,
     case when r.owner_id is not null and r.stage <> 'Requested' and jsonb_typeof(r.packet->'pet')='string'
       then left(trim(r.packet->>'pet'),80) end as pet
   from public.care_requests r
   where (select beacon_pilot.email()) is not null
     and r.provider_id=(select auth.uid()) and r.expires_at>now()
     and exists(select 1 from public.provider_profiles where account=(select auth.uid()))
 ), matches as (
   select id,service,owner_email,stage,revisions,expires_at,pet,
     row_number() over (order by
       case when section='Overview' then case stage when 'Submitted' then 0 when 'Needs information' then 1 when 'Requested' then 2 else 3 end end,
       case when section='Clients' then lower(pet) end,
       case when section='Inbox' then created_at end desc, expires_at,id) as position
   from live where section in ('Overview','Clients','Inbox')
     and (section<>'Clients' or (owner_id is not null and pet<>''))
     and (status_filter='All' or stage=status_filter)
     and strpos(lower(owner_email||' '||coalesce(pet,'')||' '||service),lower(left(trim(term),100)))>0
 ), page_rows as (
   select * from matches order by position limit 12 offset 12::bigint*greatest(page_number,0)
 )
 select jsonb_build_object(
   'rows',coalesce((select jsonb_agg(to_jsonb(p)-'position' order by position) from page_rows p),'[]'::jsonb),
   'matches',(select count(*) from matches),
   'review',count(*) filter(where stage='Submitted'),
   'waiting',count(*) filter(where stage in ('Requested','Needs information')),
   'reviewed',count(*) filter(where stage='Reviewed'),
   'owners',count(distinct owner_id) filter(where pet<>''),
   'resubmitted',count(*) filter(where revisions>1),
   'first_pass',count(*) filter(where revisions=1 and stage='Reviewed'),
   'decided',count(*) filter(where stage in ('Reviewed','Needs information') or revisions>1),
   'next_expiry',min(expires_at))
 from live
$$;
revoke all on function public.provider_workspace(text,text,text,integer) from public, anon;
grant execute on function public.provider_workspace(text,text,text,integer) to authenticated;
