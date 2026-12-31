-- After report_cards.sql. Read only. Neither storage nor the derivative table is granted.
begin;
create function public.member_report_cards(targets uuid[]) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if targets is null or cardinality(targets) not between 1 and 2
    or array_ndims(targets)<>1 or auth.uid() is null or beacon_pilot.email() is null
    or not exists(select from auth.sessions s where s.user_id=auth.uid()
      and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now()))
 then return '{}'::jsonb; end if;

 -- One statement snapshot. Reapply the same viewer projection as the worker.
 with requested as materialized (
   select distinct id from unnest(targets) as t(id) where id is not null
 ), allowed as materialized (
   select t.id from requested t cross join lateral beacon_pilot.community_reports(t.id,null,null) as p(item)
   where p.item->>'id'=t.id::text and p.item->>'has_photo'='true' and p.item->>'status'='active'
 )
 select jsonb_object_agg(r.id::text,replace(encode(c.jpg,'base64'),E'\n','')) into result
 from allowed a join public.pet_reports r on r.id=a.id
 join beacon_pilot.report_cards c on c.report_id=r.id
 join storage.objects o on o.bucket_id='pet-photos'
   and o.name=split_part(r.photo_url,'/storage/v1/object/public/pet-photos/',2)
 where r.status='active' and r.kind in ('missing','found')
   and o.version is not null and split_part(o.name,'/',1)=r.reporter_id::text
   and octet_length(c.jpg)<=65536
   and c.stamp=md5(jsonb_build_array(o.id,o.version,o.updated_at,r.photo_url)::text);
 return coalesce(result,'{}'::jsonb);
end $$;
revoke all on function public.member_report_cards(uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.member_report_cards(uuid[]) to authenticated;
commit;
