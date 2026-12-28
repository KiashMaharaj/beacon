-- Standalone controlled cutover after connected release and paired functions. Run as one transaction.
begin;
set local lock_timeout='4s';
do $$
begin
 if to_regprocedure('public.claim_delivery(text,uuid)') is null
 or not exists(select from vault.decrypted_secrets where name='beacon_delivery_secret' and decrypted_secret ~ '^[a-f0-9]{64}$')
 or not exists(select from vault.decrypted_secrets where name='beacon_project_ref' and decrypted_secret ~ '^[a-z0-9]{20}$')
 then raise exception 'Check delivery migration and Vault configuration'; end if;
 if (select count(*) from pg_trigger t join pg_class c on c.oid=t.tgrelid
 join pg_proc p on p.oid=t.tgfoid where t.tgtype=5 and t.tgenabled='O'
 and c.relnamespace='public'::regnamespace and p.pronamespace='public'::regnamespace
 and (c.relname,t.tgname,p.proname) in (
 ('profiles','on_profile_created_welcome','on_profile_created_send_welcome'),
 ('pet_reports','trg_report_notify','on_report_notify'),
 ('matches','trg_match_notify','on_match_notify')))<>3 then
 raise exception 'Unexpected delivery triggers'; end if;
end $$;

create or replace function beacon_pilot.enqueue_event(topic text, event_id uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare secret text; project text; stamp text; signature text; endpoint text;
begin
 select decrypted_secret into strict secret from vault.decrypted_secrets where name='beacon_delivery_secret';
 select decrypted_secret into strict project from vault.decrypted_secrets where name='beacon_project_ref';
 if secret !~ '^[a-f0-9]{64}$' or project !~ '^[a-z0-9]{20}$' or topic not in ('profiles','matches','pet_reports')
 then raise exception 'Invalid delivery configuration'; end if;
 endpoint:=case when topic='profiles' then 'send-welcome' else 'notify-nearby' end;
 stamp:=floor(extract(epoch from clock_timestamp()))::bigint::text;
 signature:=encode(extensions.hmac('v1:public:INSERT:'||topic||':'||event_id::text||':'||stamp,secret,'sha256'),'hex');
 perform net.http_post(
  url:='https://'||project||'.supabase.co/functions/v1/'||endpoint,
  headers:=jsonb_build_object('Content-Type','application/json','x-beacon-time',stamp,'x-beacon-signature',signature),
  body:=jsonb_build_object('type','INSERT','schema','public','table',topic,'record',jsonb_build_object('id',event_id)));
exception when others then
 -- Keep signup and report writes available. Never print secret material or payloads.
 raise warning 'Beacon delivery enqueue failed (%)',sqlstate;
end $$;
revoke all on function beacon_pilot.enqueue_event(text,uuid) from public,anon,authenticated;

create or replace function public.on_report_notify() returns trigger
 language plpgsql security definer set search_path='' as $$
begin
 if tg_relid='public.pet_reports'::regclass and tg_op='INSERT' and new.kind='missing' and new.status='active' and new.last_seen_lat is not null and new.last_seen_lng is not null then
  perform beacon_pilot.enqueue_event('pet_reports',new.id);
 end if;
 return new;
end $$;
revoke all on function public.on_report_notify() from public,anon,authenticated;
create or replace function public.on_match_notify() returns trigger
 language plpgsql security definer set search_path='' as $$
begin
 if tg_relid='public.matches'::regclass and tg_op='INSERT' and new.status='suggested' then
  perform beacon_pilot.enqueue_event('matches',new.id);
 end if;
 return new;
end $$;
revoke all on function public.on_match_notify() from public,anon,authenticated;
create or replace function public.on_profile_created_send_welcome() returns trigger
 language plpgsql security definer set search_path='' as $$
begin
 if tg_relid='public.profiles'::regclass and tg_op='INSERT' and true then
  perform beacon_pilot.enqueue_event('profiles',new.id);
 end if;
 return new;
end $$;
revoke all on function public.on_profile_created_send_welcome() from public,anon,authenticated;
commit;
