-- Service-only notification delivery. No bearer tokens belong in a browser result.
revoke execute on function public.nearby_push_targets(float8,float8,public.pet_species,uuid),
 public.report_owner_targets(uuid) from public,anon,authenticated;
grant execute on function public.nearby_push_targets(float8,float8,public.pet_species,uuid),
 public.report_owner_targets(uuid) to service_role;
revoke insert,update,delete,truncate on public.profiles from public,anon,authenticated;
grant update(full_name,avatar_url,phone) on public.profiles to authenticated;
alter policy profiles_select_all on public.profiles to authenticated using(id=(select auth.uid()));
alter policy sightings_select_all on public.sightings to authenticated using(reporter_id=(select auth.uid()) or exists(select from public.pet_reports r where r.id=report_id and r.reporter_id=(select auth.uid())));
alter policy pet_photos_public_read on storage.objects to authenticated using(bucket_id='pet-photos' and (storage.foldername(name))[1]=auth.uid()::text);
