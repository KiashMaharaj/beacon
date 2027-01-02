-- Draft-only. Requires insights.sql. No recipient export, provider sync or delivery.
begin;
create table beacon_pilot.newsletter_choices (
  event_id uuid primary key default gen_random_uuid(),
  account uuid not null,
  binding bytea not null,
  sequence bigint generated always as identity unique,
  at_time timestamptz not null default clock_timestamp(),
  action text not null check(action in ('subscribe','withdraw')),
  channel text not null default 'email',
  purpose text not null default 'Beacon Neighbourhood',
  method text not null default 'authenticated in-app written choice',
  notice_version text not null,
  notice text not null,
  region text not null, reader text not null
);
create index newsletter_history on beacon_pilot.newsletter_choices(account,sequence desc);
create index newsletter_suppression on beacon_pilot.newsletter_choices(binding,sequence desc);
create table beacon_pilot.newsletter_drafts (
  id uuid primary key default gen_random_uuid(), author uuid not null,
  revision int not null default 1, edited timestamptz not null default clock_timestamp(),
  subject text not null check(length(subject) between 1 and 100),
  body text not null check(length(body) between 1 and 6000),
  sponsor text not null check(length(sponsor)<=300),
  region text not null, reader text not null
);
alter table beacon_pilot.newsletter_choices enable row level security;
alter table beacon_pilot.newsletter_drafts enable row level security;
revoke all on beacon_pilot.newsletter_choices,beacon_pilot.newsletter_drafts from public,anon,authenticated;
create function beacon_pilot.newsletter(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); mail text:=beacon_pilot.email(); address_key bytea;
 version constant text:='neighbourhood-email-v1';
 wording constant text:='I agree to receive Beacon Neighbourhood by email from Kiash Maharaj (Beacon) at my confirmed account address, up to once a month. It may include pet care tips, local events, Beacon updates and clearly labelled sponsored pet services, tailored to my chosen region and reader type. I can unsubscribe free in More at any time.';
 area text:=args->>'region'; audience text:=args->>'reader';
 last_choice beacon_pilot.newsletter_choices; item beacon_pilot.newsletter_drafts;
 ref uuid; total bigint; recent jsonb; allowed boolean;
begin
 perform set_config('response.headers','[{"Cache-Control":"private, no-store"}]',true);
 if mail is null or me is null or op is null or jsonb_typeof(args) is distinct from 'object'
   or not exists(select from auth.sessions s where s.user_id=me and s.id::text=auth.jwt()->>'session_id'
     and (s.not_after is null or s.not_after>clock_timestamp())) then return null; end if;
 address_key:=sha256(convert_to(mail,'UTF8'));
 if op not in ('preference','withdraw') and
   (area is null or area not in ('All','Unknown','Eastern Cape','Free State','Gauteng','KwaZulu-Natal','Limpopo','Mpumalanga','Northern Cape','North West','Western Cape')
   or audience is null or audience not in ('All','Unknown','Owner','Business','Both')) then return null; end if;
 if op in ('preference','withdraw','subscribe') then
   if op<>'preference' then perform pg_advisory_xact_lock(hashtextextended(me::text,560)); end if;
   select * into last_choice from beacon_pilot.newsletter_choices where account=me order by sequence desc limit 1;
   if op='subscribe' then
     if area='All' or audience='All' or args->'agree' is distinct from 'true'::jsonb
       or args->>'version' is distinct from version or args->>'previous' is distinct from last_choice.event_id::text
       or args->>'binding' is distinct from encode(address_key,'hex') then return null; end if;
     if (select count(*) from beacon_pilot.newsletter_choices where account=me and at_time>now()-interval '24 hours' and action='subscribe')>=12 then return null; end if;
   elsif op='withdraw' and last_choice.action='withdraw' and last_choice.binding=address_key then
     op:='preference';
   end if;
   if op<>'preference' then
     insert into beacon_pilot.newsletter_choices(account,binding,action,notice_version,notice,region,reader)
      values(me,address_key,op,version,case when op='subscribe' then wording else 'Unsubscribe from Beacon Neighbourhood' end,
       case when op='subscribe' then area else 'Unknown' end,case when op='subscribe' then audience else 'Unknown' end)
      returning * into last_choice;
   end if;
   allowed:=coalesce(last_choice.binding=address_key and last_choice.action='subscribe' and last_choice.notice_version=version,false);
   return jsonb_build_object('subscribed',allowed,'address',mail,'binding',encode(address_key,'hex'),'previous',last_choice.event_id,'version',version,'notice',wording,
     'region',case when allowed then last_choice.region else 'Unknown' end,'reader',case when allowed then last_choice.reader else 'Unknown' end);
 end if;
 if op not in ('studio','save','open') or auth.jwt()->>'aal' is distinct from 'aal2'
   or not exists(select from auth.mfa_factors where user_id=me and factor_type='totp' and status='verified')
   then return null; end if;
 perform 1 from beacon_pilot.insight_access a where a.account=me and a.is_owner and a.accepted is not null
   and a.revoked is null and a.binding=address_key for share;
 if not found then return null; end if;
 ref:=(args->>'id')::uuid;
 if op='open' then
   select * into item from beacon_pilot.newsletter_drafts where id=ref;
   if not found then return null; end if;
   area:=item.region; audience:=item.reader;
 elsif op='save' then
   if coalesce(length(btrim(args->>'subject')),0) not between 1 and 100
     or coalesce(length(btrim(args->>'body')),0) not between 1 and 6000
     or args->>'subject' ~ '[[:cntrl:]]' or length(coalesce(args->>'sponsor',''))>300 then return null; end if;
   if ref is null then
     insert into beacon_pilot.newsletter_drafts(author,subject,body,sponsor,region,reader)
      values(me,btrim(args->>'subject'),btrim(args->>'body'),coalesce(args->>'sponsor',''),area,audience) returning * into item;
   else
     update beacon_pilot.newsletter_drafts set subject=btrim(args->>'subject'),body=btrim(args->>'body'),
      sponsor=coalesce(args->>'sponsor',''),region=area,reader=audience,revision=revision+1,edited=clock_timestamp()
      where id=ref and revision=(args->>'revision')::int returning * into item;
     if not found then return null; end if;
   end if;
 end if;
 insert into beacon_pilot.insight_audit values(me,now(),'newsletter_'||op,item.id);
 select count(*) into total from
  (select distinct on(account) * from beacon_pilot.newsletter_choices order by account,sequence desc) c
  join auth.users u on u.id=c.account
  where c.action='subscribe' and c.notice_version=version and c.binding=sha256(convert_to(lower(btrim(u.email)),'UTF8'))
  and u.email_confirmed_at is not null and u.deleted_at is null and u.is_anonymous is false
  and (u.banned_until is null or u.banned_until<=now())
  and (area='All' or c.region=area) and (audience='All' or c.reader=audience);
 select coalesce(jsonb_agg(t),'[]') into recent from
  (select id,subject,edited from beacon_pilot.newsletter_drafts order by edited desc limit 25) t;
 return jsonb_build_object('count',total,'recent',recent,'draft',case when item.id is not null then to_jsonb(item)-'author' end);
exception when invalid_text_representation or numeric_value_out_of_range then return null;
end $$;
create function public.newsletter(op text,args jsonb) returns jsonb language sql security invoker set search_path=''
as $$ select beacon_pilot.newsletter(op,args) $$;
revoke all on function beacon_pilot.newsletter(text,jsonb),public.newsletter(text,jsonb) from public,anon,authenticated;
grant execute on function beacon_pilot.newsletter(text,jsonb),public.newsletter(text,jsonb) to authenticated;
commit;
