-- After member_report_cards. No existing consent is inferred.
begin;
create table beacon_pilot.report_previews (
 report_id uuid primary key references public.pet_reports(id) on delete cascade,
 actor uuid not null,
 revision text not null,
 display_name text not null,
 province text not null,
 approved_at timestamptz not null,
 expires_at timestamptz not null,
 withdrawn_at timestamptz,
 scope_version integer not null default 1 check(scope_version=1)
);
alter table beacon_pilot.report_previews enable row level security;
revoke all on beacon_pilot.report_previews from public,anon,authenticated,service_role;

-- Do not expose the older exact-id projection (includes coordinates) to guests
-- or to unconfirmed identities. Existing confirmed member projection is unchanged.
create or replace function public.community_reports(target uuid default null,before_time timestamptz default null,before_id uuid default null)
returns setof jsonb language sql stable security definer set search_path='' as $$
 select * from beacon_pilot.community_reports(target,before_time,before_id)
 where beacon_pilot.email() is not null
$$;
revoke execute on function public.community_reports(uuid,timestamptz,uuid) from public,anon;

-- Only the service-created sanitized card can be selected. A stamp miss, replacement,
-- missing derivative or ineligible author makes the entire preview unavailable.
create function beacon_pilot.preview_source(target uuid)
returns table(author uuid, revision text, summary jsonb)
language sql stable security definer set search_path='' set timezone='UTC' as $$
 select r.reporter_id,
   encode(sha256(convert_to(jsonb_build_array(r.id,r.reporter_id,r.updated_at,r.kind,r.species,
     r.created_at,c.stamp,encode(sha256(c.jpg),'hex'))::text,'UTF8')),'hex'),
   jsonb_build_object('species',r.species,'kind',r.kind,
     'days',greatest(0,floor(extract(epoch from now()-r.created_at)/86400)),
     'jpg',replace(encode(c.jpg,'base64'),E'\n',''))
 from public.pet_reports r
 join auth.users u on u.id=r.reporter_id and u.email_confirmed_at is not null
    and (u.banned_until is null or u.banned_until<=now()) and u.deleted_at is null
 left join storage.objects o on o.bucket_id='pet-photos'
    and o.name=split_part(r.photo_url,'/storage/v1/object/public/pet-photos/',2)
    and o.version is not null and split_part(o.name,'/',1)=r.reporter_id::text
 left join beacon_pilot.report_cards c on c.report_id=r.id and o.id is not null
    and c.stamp=md5(jsonb_build_array(o.id,o.version,o.updated_at,r.photo_url)::text)
 where r.id=target and r.status='active' and r.reunited_at is null
   and r.kind in ('missing','found') and (r.photo_url is null or c.jpg is not null)
$$;
revoke all on function beacon_pilot.preview_source(uuid) from public,anon,authenticated,service_role;

create function beacon_pilot.withdraw_preview() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update beacon_pilot.report_previews set withdrawn_at=now()
 where report_id=old.id and withdrawn_at is null;
 return new;
end $$;
revoke all on function beacon_pilot.withdraw_preview() from public,anon,authenticated,service_role;
create trigger withdraw_preview after update on public.pet_reports
for each row execute function beacon_pilot.withdraw_preview();

-- POST only (volatile). A miss, non-consent and an expired/closed link look alike.
create function public.read_report_preview(target uuid) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
begin
 perform set_config('response.headers','[{"Cache-Control":"private, no-store"}]',true);
 return (select s.summary || jsonb_build_object('name',p.display_name,'province',p.province)
   from beacon_pilot.report_previews p cross join lateral beacon_pilot.preview_source(p.report_id) s
   where p.report_id=target and p.actor=s.author and p.revision=s.revision and p.scope_version=1
     and p.withdrawn_at is null and p.expires_at>clock_timestamp());
end $$;
revoke all on function public.read_report_preview(uuid) from public,anon,authenticated,service_role;
-- Internal projection only. Guest access starts with report_preview_budget.sql.

create function public.manage_report_preview(target uuid, op text, expected text default null,
 label text default '', region text default '', consent_v1 boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare src record; current_row beacon_pilot.report_previews; ticket text;
begin
 perform set_config('response.headers','[{"Cache-Control":"private, no-store"}]',true);
 if auth.uid() is null or beacon_pilot.email() is null or not exists(
   select from auth.sessions s where s.user_id=auth.uid() and s.id::text=auth.jwt()->>'session_id'
    and (s.not_after is null or s.not_after>now()))
 then raise exception 'Access denied'; end if;
 perform from public.pet_reports where id=target and reporter_id=auth.uid() for update;
 if not found then raise exception 'Access denied'; end if;
 if op='withdraw' then
   update beacon_pilot.report_previews set withdrawn_at=clock_timestamp()
   where report_id=target and withdrawn_at is null;
   return '{}'::jsonb;
 end if;
 select * into current_row from beacon_pilot.report_previews where report_id=target;
 select * into src from beacon_pilot.preview_source(target);
 if not found then
   if op='review' then return jsonb_build_object('pending',true); end if;
   raise exception 'Preview unavailable';
 end if;
 ticket:=src.revision||':'||coalesce(extract(epoch from current_row.approved_at)::text,'')||':'||
    coalesce(extract(epoch from current_row.withdrawn_at)::text,'');
 if op='review' then
   return src.summary || jsonb_build_object('ticket',ticket,'published',public.read_report_preview(target) is not null,
      'expires',current_row.expires_at,'name',current_row.display_name,'province',current_row.province);
 end if;
 if op is distinct from 'publish' or consent_v1 is not true or expected is distinct from ticket
   or region is null or region not in ('Eastern Cape','Free State','Gauteng','KwaZulu-Natal','Limpopo',
      'Mpumalanga','Northern Cape','North West','Western Cape')
   or label is null or char_length(label)>28 or label<>btrim(label) or label ~ '[^A-Za-zÀ-ÖØ-öø-ÿ ''-]'
 then raise exception 'Review again'; end if;
 insert into beacon_pilot.report_previews(report_id,actor,revision,display_name,province,approved_at,expires_at)
 values(target,auth.uid(),src.revision,label,region,clock_timestamp(),clock_timestamp()+interval '7 days')
 on conflict(report_id) do update set actor=excluded.actor,revision=excluded.revision,display_name=excluded.display_name,
 province=excluded.province,approved_at=excluded.approved_at,expires_at=excluded.expires_at,withdrawn_at=null;
 return '{}'::jsonb;
end $$;
revoke all on function public.manage_report_preview(uuid,text,text,text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.manage_report_preview(uuid,text,text,text,text,boolean) to authenticated;
commit;
