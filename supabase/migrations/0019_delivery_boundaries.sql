-- Service-only notification delivery. No bearer tokens belong in a browser result.
revoke execute on function public.nearby_push_targets(float8,float8,public.pet_species,uuid),
 public.report_owner_targets(uuid) from public,anon,authenticated;
grant execute on function public.nearby_push_targets(float8,float8,public.pet_species,uuid),
 public.report_owner_targets(uuid) to service_role;
alter function public.nearby_push_targets(float8,float8,public.pet_species,uuid) set search_path='';
create or replace function public.report_owner_targets(p_report uuid)
 returns table(push_token text) language sql stable security definer set search_path='' as $$
 select np.push_token from public.pet_reports r join public.notification_prefs np on np.user_id=r.reporter_id
 where r.id=p_report and r.status='active' and np.alerts_enabled and np.push_token is not null
$$;
revoke all on function public.admin_list_users(),public.is_admin() from public,anon;
grant execute on function public.admin_list_users(),public.is_admin() to authenticated;
-- Profile creation is handled by the auth trigger. Admin status is operator-only.
revoke insert,update,delete,truncate on public.profiles from public,anon,authenticated;
grant update(full_name,avatar_url,phone) on public.profiles to authenticated;
drop policy if exists profiles_insert_own on public.profiles;
alter policy reports_admin_all on public.pet_reports to authenticated;
alter policy sightings_admin_all on public.sightings to authenticated;
alter policy flags_select_admin on public.flags to authenticated;
alter policy flags_delete_admin on public.flags to authenticated;

-- A finder can suggest only their own active find against a different owner's active loss.
revoke insert,update,delete,truncate on public.matches from public,anon,authenticated;
grant insert(found_report_id,missing_report_id,score),update(status) on public.matches to authenticated;
create function beacon_pilot.valid_pair(f uuid,m uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.pet_reports a join public.pet_reports b on a.species=b.species
 where a.id=f and b.id=m and a.kind='found' and b.kind='missing'
 and a.reporter_id=auth.uid() and b.reporter_id<>auth.uid()
 and a.status='active' and b.status='active')
$$;
revoke all on function beacon_pilot.valid_pair(uuid,uuid) from public,anon;
grant execute on function beacon_pilot.valid_pair(uuid,uuid) to authenticated;
alter policy matches_insert_by_finder on public.matches to authenticated
 with check(score between 0 and 100 and status='suggested' and beacon_pilot.valid_pair(found_report_id,missing_report_id));

-- At most one delivery attempt per committed insert. Ignore stale or replayed events.
create table beacon_pilot.delivery_claims (
 topic text not null, event_id uuid not null, actor uuid not null,
 claimed_at timestamptz not null default now(), primary key(topic,event_id)
);
alter table beacon_pilot.delivery_claims enable row level security;
revoke all on beacon_pilot.delivery_claims from public,anon,authenticated;
create index delivery_window on beacon_pilot.delivery_claims(actor,topic,claimed_at);
create function public.claim_delivery(topic_name text,event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare payload jsonb; sender uuid;
begin
 if topic_name='profiles' then
   select jsonb_build_object('id',p.id,'full_name',p.full_name),p.id into payload,sender
   from public.profiles p where p.id=event_id and p.created_at between now()-interval '15 minutes' and now();
 elsif topic_name='pet_reports' then
   select jsonb_build_object('id',p.id,'kind',p.kind,'status',p.status,'last_seen_lat',p.last_seen_lat,
     'last_seen_lng',p.last_seen_lng,'species',p.species,'reporter_id',p.reporter_id),p.reporter_id into payload,sender
   from public.pet_reports p where p.id=event_id and p.status='active' and p.kind='missing'
    and p.last_seen_lat is not null and p.last_seen_lng is not null
    and p.created_at between now()-interval '15 minutes' and now();
 elsif topic_name='matches' then
   select jsonb_build_object('id',t.id,'missing_report_id',t.missing_report_id,'found_report_id',t.found_report_id),a.reporter_id
   into payload,sender from public.matches t join public.pet_reports a on t.found_report_id=a.id
   join public.pet_reports b on t.missing_report_id=b.id where t.id=event_id and t.status='suggested'
    and a.kind='found' and b.kind='missing' and a.reporter_id<>b.reporter_id and a.species=b.species
    and a.status='active' and b.status='active' and t.created_at between now()-interval '15 minutes' and now();
 end if;
 if sender is null then return null; end if;
 perform pg_advisory_xact_lock(hashtextextended(sender::text,0));
 if (select count(*) from beacon_pilot.delivery_claims d where d.actor=sender and d.topic=topic_name
    and d.claimed_at>now()-interval '1 hour')>=5 then return null; end if;
 insert into beacon_pilot.delivery_claims values(topic_name,event_id,sender,now()) on conflict do nothing;
 if not found then return null; end if;
 delete from beacon_pilot.delivery_claims where claimed_at<now()-interval '2 days';
 return payload;
end $$;
revoke all on function public.claim_delivery(text,uuid) from public,anon,authenticated;
grant execute on function public.claim_delivery(text,uuid) to service_role;
