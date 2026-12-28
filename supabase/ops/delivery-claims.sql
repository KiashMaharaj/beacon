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
 return payload;
end $$;
revoke all on function public.claim_delivery(text,uuid) from public,anon,authenticated;
grant execute on function public.claim_delivery(text,uuid) to service_role;
