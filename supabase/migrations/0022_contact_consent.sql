-- Transient affirmative input, consumed before storage. An old true consent
-- carried forward by PATCH cannot authorize a different phone or email.
alter table public.pet_reports add column confirm_contact_change boolean not null default false;
create function beacon_pilot.guard_report_contact() returns trigger language plpgsql
security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' then
   if old.reporter_id is distinct from new.reporter_id then
     raise exception 'Report ownership cannot change';
   end if;
   if row(new.contact_pref,new.contact_value,new.contact_consent)
      is not distinct from row(old.contact_pref,old.contact_value,old.contact_consent) then
     new.confirm_contact_change:=false;
     return new;
   end if;
 end if;
 if new.contact_pref='in_app' or not new.contact_consent then
   new.contact_consent:=false;
   new.contact_value:=null;
   new.contact_pref:='in_app';
 else
   if new.reporter_id is distinct from auth.uid() or
      (tg_op='UPDATE' and not new.confirm_contact_change) then
     raise exception 'Fresh owner consent required';
   end if;
   if new.contact_value is null or length(new.contact_value)>120 or not (
     (new.contact_pref='phone' and new.contact_value ~ '^[+0-9 ()-]{7,25}$' and length(regexp_replace(new.contact_value,'[^0-9]','','g'))>=7)
     or (new.contact_pref='email' and new.contact_value ~ '^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9.-]+[.][a-zA-Z]{2,}$')
   ) then raise exception 'Invalid shared contact'; end if;
 end if;
 new.confirm_contact_change:=false;
 return new;
end $$;
revoke all on function beacon_pilot.guard_report_contact() from public,anon,authenticated;
create trigger guard_report_contact before insert or update on public.pet_reports
 for each row execute function beacon_pilot.guard_report_contact();
